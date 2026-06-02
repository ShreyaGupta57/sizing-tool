"""SQL Analytics sizing (production only).

User inputs:
- Total number of users
- Data per query (GB)
- Hours per day the warehouse is up
- Days per month
- Months

Sizing rules:
- Warehouse size from data per query (upper bound of each range)
- Concurrent users  = 10% of total users
- Clusters          = max(1, floor(concurrent_users / 10))

Databricks:
  dbu_monthly = cost_per_hour × clusters × uptime_hours × days

AWS (driver + workers per cluster):
  per_cluster_aws_hr = driver_$/hr × 1 + i3.2xlarge_$/hr × workers_per_cluster
  aws_monthly        = per_cluster_aws_hr × clusters × uptime_hours × days

Pro doesn't ship X-Large or 2X-Large; data sizes that map there round up to 4X-Large.
"""

from __future__ import annotations

from math import floor

from pydantic import BaseModel, Field

from .models import growth_geometric_total, monthly_growth_factor
from .pricing import DEFAULT_REGION, WarehouseSize, get_pricing
from .regions import hourly_price



def pick_warehouse_size(data_per_query_gb: float) -> WarehouseSize:
    """Lower bound of the customer's data-volume → size table.

    The table lists ranges (XXS-S, S-M, M-L, etc.). We take the lower end of
    each range. SQL Warehouse Pro doesn't ship XXS, X-Large or 2X-Large; those
    snap to Small (small data) or 4X-Large (big data).
    """
    if data_per_query_gb < 1:
        return "small"  # Range XXS–S, XXS not priced → Small
    if data_per_query_gb < 10:
        return "small"  # S–M → S
    if data_per_query_gb < 100:
        return "medium"  # M–L → M
    if data_per_query_gb < 1024:  # 100 GB - 1 TB
        return "large"  # L–XL → L
    if data_per_query_gb < 10240:  # 1 - 10 TB
        return "4x-large"  # XL–2XL → XL, not priced → 4XL
    if data_per_query_gb < 102400:  # 10 - 100 TB
        return "4x-large"  # 2XL–4XL → 2XL, not priced → 4XL
    return "4x-large"  # > 100 TB


def concurrent_cluster_count(users: int) -> int:
    """Concurrent users = 10% of total, then one cluster per full 10 users (min 1)."""
    return max(1, floor(users * 0.10 / 10))


class SqlSizingIn(BaseModel):
    users: int = Field(gt=0, description="Total number of users")
    data_per_query_gb: float = Field(gt=0, description="Avg data scanned per query in GB at month 1")
    uptime_hours_per_day: float = Field(gt=0, le=24, description="Total hours per day the warehouse is up")
    days_per_month: int = Field(gt=0, le=31, description="Active days per month")
    months: int = Field(default=24, gt=0, le=120, description="How many months of production")
    annual_data_growth_pct: float = Field(
        default=0, ge=0, le=500,
        description="Annual data growth (%). Per-month data = base × (1+g/100)^((n-1)/12). "
                    "If grown data crosses a warehouse-size threshold, that month's cost steps up.",
    )
    region: str = Field(
        default=DEFAULT_REGION,
        description="AWS region code (used to look up i3 family list prices for driver + workers).",
    )


class SqlSizingOut(BaseModel):
    # Month-1 sizing (the "primary" warehouse the customer starts on)
    warehouse_size: WarehouseSize
    warehouse_size_label: str
    workers_per_cluster: int
    driver_instance: str

    concurrent_users: float
    num_clusters: int
    hours_per_day: float

    # Pricing for the month-1 size
    cost_per_hour_per_cluster: float  # DBU-side $/hr (post-Barclays discount)
    list_dbu_price: float
    barclays_discount: float
    dbu_per_hour_per_cluster: float

    aws_driver_hourly_usd: float
    aws_workers_hourly_usd: float

    # Month-1 cost components
    dbu_monthly: float
    aws_monthly: float
    monthly_cost: float

    # Growth + per-month series (length == min(months, 12); cost may step
    # up across the series as warehouse size changes with data growth)
    annual_data_growth_pct: float
    monthly_growth_factor: float            # = (1+g/100)^(1/12) applied to data per query
    monthly_costs: list[float]              # per-month total cost (DBU + AWS), with re-sizing
    monthly_sizes: list[WarehouseSize]      # warehouse size chosen each month

    months: int
    total_cost: float                       # SUM(monthly_costs) extended over `months`


def _per_month_size_series(
    base_data_gb: float, factor: float, months: int
) -> list[WarehouseSize]:
    """For each month n=1..min(months,12), grow data and pick a warehouse size."""
    horizon = min(months, 12)
    sizes: list[WarehouseSize] = []
    for n in range(horizon):
        data_n = base_data_gb * (factor ** n)
        sizes.append(pick_warehouse_size(data_n))
    return sizes


def calculate_sql_sizing(inp: SqlSizingIn) -> SqlSizingOut:
    pricing = get_pricing()

    # 1. Month-1 sizing
    size = pick_warehouse_size(inp.data_per_query_gb)
    shape = pricing.cluster_shapes[size]
    workers_per_cluster = shape.workers
    driver_instance = shape.driver_instance

    # 2. Clusters (10% of users → 1 cluster per 10 concurrent, min 1)
    concurrent_users = inp.users * 0.10
    num_clusters = concurrent_cluster_count(inp.users)

    # 3. Month-1 DBU + AWS cost
    p = pricing.warehouse_prices[size]
    cost_per_hour = p.cost_per_hour
    dbu_monthly = cost_per_hour * num_clusters * inp.uptime_hours_per_day * inp.days_per_month

    driver_hourly = hourly_price(inp.region, driver_instance)
    worker_hourly = hourly_price(inp.region, "i3.2xlarge")
    per_cluster_aws_hr = driver_hourly + worker_hourly * workers_per_cluster
    aws_monthly = per_cluster_aws_hr * num_clusters * inp.uptime_hours_per_day * inp.days_per_month

    monthly_cost = dbu_monthly + aws_monthly

    # 4. Per-month series with growth-driven re-sizing
    factor = monthly_growth_factor(inp.annual_data_growth_pct)
    sizes_per_month = _per_month_size_series(inp.data_per_query_gb, factor, inp.months)
    monthly_costs: list[float] = []
    for size_n in sizes_per_month:
        shape_n = pricing.cluster_shapes[size_n]
        price_n = pricing.warehouse_prices[size_n]
        driver_n = hourly_price(inp.region, shape_n.driver_instance)
        per_cluster_aws_n = driver_n + worker_hourly * shape_n.workers
        dbu_n = price_n.cost_per_hour * num_clusters * inp.uptime_hours_per_day * inp.days_per_month
        aws_n = per_cluster_aws_n * num_clusters * inp.uptime_hours_per_day * inp.days_per_month
        monthly_costs.append(dbu_n + aws_n)

    # Total over the full configured period. If months > 12, extend the last
    # month's cost for the remaining months (a reasonable approximation —
    # once a customer has hit the largest tier they need, growth keeps the
    # same warehouse).
    if inp.months <= 12:
        total = sum(monthly_costs)
    else:
        total = sum(monthly_costs) + monthly_costs[-1] * (inp.months - 12)

    return SqlSizingOut(
        warehouse_size=size,
        warehouse_size_label=p.size_label,
        workers_per_cluster=workers_per_cluster,
        driver_instance=driver_instance,
        concurrent_users=concurrent_users,
        num_clusters=num_clusters,
        hours_per_day=inp.uptime_hours_per_day,
        cost_per_hour_per_cluster=cost_per_hour,
        list_dbu_price=p.list_dbu_price,
        barclays_discount=p.barclays_discount,
        dbu_per_hour_per_cluster=p.dbu_per_hour,
        aws_driver_hourly_usd=driver_hourly,
        aws_workers_hourly_usd=worker_hourly * workers_per_cluster,
        dbu_monthly=dbu_monthly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        annual_data_growth_pct=inp.annual_data_growth_pct,
        monthly_growth_factor=factor,
        monthly_costs=monthly_costs,
        monthly_sizes=sizes_per_month,
        months=inp.months,
        total_cost=total,
    )


# ---------------------------------------------------------------------------
# SQL Development sizing — shorter form, no peak/off-peak split.
# ---------------------------------------------------------------------------


class SqlDevSizingIn(BaseModel):
    developers: int = Field(gt=0, description="Number of developers using the warehouse")
    data_per_query_gb: float = Field(gt=0, description="Avg data scanned per query in GB")
    hours_per_day: float = Field(gt=0, le=24, description="Hours per day the warehouse is up")
    days_per_month: int = Field(gt=0, le=31, description="Active days per month")
    months: int = Field(default=6, gt=0, le=120, description="Development phase length in months")
    region: str = Field(
        default=DEFAULT_REGION,
        description="AWS region code for i3 family lookup.",
    )


class SqlDevSizingOut(BaseModel):
    warehouse_size: WarehouseSize
    warehouse_size_label: str
    workers_per_cluster: int
    driver_instance: str

    developers: int
    num_clusters: int

    dbu_per_hour_per_cluster: float
    cost_per_hour_per_cluster: float
    list_dbu_price: float
    barclays_discount: float
    aws_driver_hourly_usd: float
    aws_workers_hourly_usd: float  # workers × per-worker $/hr (total)

    dbu_monthly: float
    aws_monthly: float
    monthly_cost: float
    months: int
    total_cost: float


class BiDailyInputs(BaseModel):
    daily_reports: int = Field(gt=0, description="Number of dashboards refreshed daily")
    refresh_minutes_per_report: float = Field(gt=0, description="Avg refresh time per dashboard in minutes")
    data_per_refresh_gb: float = Field(gt=0, description="Avg data scanned per refresh in GB at month 1")
    days_per_month: int = Field(gt=0, le=31, description="Active days per month (typical 30)")
    months: int = Field(default=24, gt=0, le=120, description="How many months of production")
    annual_data_growth_pct: float = Field(
        default=0, ge=0, le=500,
        description="Annual data growth (%). Refresh time scales linearly with data, "
                    "so each month's cost compounds by (1+g/100)^(1/12).",
    )
    region: str = Field(default=DEFAULT_REGION, description="AWS region for i3 family lookup")


class BiDailyOut(BaseModel):
    warehouse_size: WarehouseSize
    warehouse_size_label: str
    workers_per_cluster: int
    driver_instance: str

    daily_reports: int
    num_clusters: int  # informational — max parallelism, doesn't multiply cost
    total_refresh_hours_per_day: float
    refresh_minutes_per_report: float

    cost_per_hour_per_cluster: float
    list_dbu_price: float
    barclays_discount: float
    dbu_per_hour_per_cluster: float
    aws_driver_hourly_usd: float
    aws_workers_hourly_usd: float

    dbu_monthly: float
    aws_monthly: float
    monthly_cost: float
    annual_data_growth_pct: float
    monthly_growth_factor: float       # = (1+g/100)^(1/12)
    final_month_cost: float            # month_N cost projected at full growth
    months: int
    total_cost: float                  # geometric sum across `months`


def calculate_bi_daily_sizing(inp: BiDailyInputs) -> BiDailyOut:
    pricing = get_pricing()
    size = pick_warehouse_size(inp.data_per_refresh_gb)
    shape = pricing.cluster_shapes[size]
    workers_per_cluster = shape.workers
    driver_instance = shape.driver_instance

    # Cluster count: 10% of daily reports / 10 (min 1). Informational only —
    # it represents max parallelism but does not multiply cost (SQL warehouses
    # are billed by uptime, so 1 cluster running 8 hrs costs the same as 2
    # clusters running 4 hrs each).
    num_clusters = max(1, floor(inp.daily_reports * 0.10 / 10))

    total_refresh_hours_per_day = (
        inp.daily_reports * inp.refresh_minutes_per_report
    ) / 60

    p = pricing.warehouse_prices[size]
    cost_per_hour = p.cost_per_hour
    dbu_monthly = cost_per_hour * total_refresh_hours_per_day * inp.days_per_month

    driver_hourly = hourly_price(inp.region, driver_instance)
    worker_hourly = hourly_price(inp.region, "i3.2xlarge")
    per_cluster_aws_hr = driver_hourly + worker_hourly * workers_per_cluster
    aws_monthly = per_cluster_aws_hr * total_refresh_hours_per_day * inp.days_per_month

    monthly_cost = dbu_monthly + aws_monthly

    factor = monthly_growth_factor(inp.annual_data_growth_pct)
    final_month_cost = monthly_cost * (factor ** (inp.months - 1))
    total = growth_geometric_total(monthly_cost, inp.months, factor)

    return BiDailyOut(
        warehouse_size=size,
        warehouse_size_label=p.size_label,
        workers_per_cluster=workers_per_cluster,
        driver_instance=driver_instance,
        daily_reports=inp.daily_reports,
        num_clusters=num_clusters,
        total_refresh_hours_per_day=total_refresh_hours_per_day,
        refresh_minutes_per_report=inp.refresh_minutes_per_report,
        cost_per_hour_per_cluster=cost_per_hour,
        list_dbu_price=p.list_dbu_price,
        barclays_discount=p.barclays_discount,
        dbu_per_hour_per_cluster=p.dbu_per_hour,
        aws_driver_hourly_usd=driver_hourly,
        aws_workers_hourly_usd=worker_hourly * workers_per_cluster,
        dbu_monthly=dbu_monthly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        annual_data_growth_pct=inp.annual_data_growth_pct,
        monthly_growth_factor=factor,
        final_month_cost=final_month_cost,
        months=inp.months,
        total_cost=total,
    )


def calculate_sql_dev_sizing(inp: SqlDevSizingIn) -> SqlDevSizingOut:
    pricing = get_pricing()
    size = pick_warehouse_size(inp.data_per_query_gb)
    shape = pricing.cluster_shapes[size]
    workers_per_cluster = shape.workers
    driver_instance = shape.driver_instance

    # One cluster per 10 developers, minimum 1.
    num_clusters = max(1, floor(inp.developers / 10))

    p = pricing.warehouse_prices[size]
    cost_per_hour = p.cost_per_hour
    dbu_monthly = cost_per_hour * num_clusters * inp.hours_per_day * inp.days_per_month

    driver_hourly = hourly_price(inp.region, driver_instance)
    worker_hourly = hourly_price(inp.region, "i3.2xlarge")
    per_cluster_aws_hr = driver_hourly + worker_hourly * workers_per_cluster
    aws_monthly = per_cluster_aws_hr * num_clusters * inp.hours_per_day * inp.days_per_month

    monthly_cost = dbu_monthly + aws_monthly

    return SqlDevSizingOut(
        warehouse_size=size,
        warehouse_size_label=p.size_label,
        workers_per_cluster=workers_per_cluster,
        driver_instance=driver_instance,
        developers=inp.developers,
        num_clusters=num_clusters,
        dbu_per_hour_per_cluster=p.dbu_per_hour,
        cost_per_hour_per_cluster=cost_per_hour,
        list_dbu_price=p.list_dbu_price,
        barclays_discount=p.barclays_discount,
        aws_driver_hourly_usd=driver_hourly,
        aws_workers_hourly_usd=worker_hourly * workers_per_cluster,
        dbu_monthly=dbu_monthly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        months=inp.months,
        total_cost=monthly_cost * inp.months,
    )
