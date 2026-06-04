from math import ceil
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .. import __version__
from .pricing import DEFAULT_REGION
from .regions import hourly_price


class VersionOut(BaseModel):
    version: str
    brand_name: str = "Barclays"

    @classmethod
    def from_metadata(cls, brand_name: str = "Barclays"):
        return cls(version=__version__, brand_name=brand_name)


# --- ETL sizing ---

Complexity = Literal["simple", "medium", "complex"]

COMPLEXITY_SECONDS: dict[Complexity, int] = {
    "simple": 30,
    "medium": 60,
    "complex": 90,
}

CORES_PER_NODE = 8
DBUS_PER_NODE = 2
DRIVER_DBUS = 2
PARTITION_MB = 128
CLASSIC_DBU_PRICE = 0.23
ALL_PURPOSE_DBU_PRICE = 0.50  # interactive / development compute

# Default target runtime per run when no SLA is provided.
# Used to auto-decide a reasonable worker count.
DEFAULT_TARGET_MINUTES: dict[Complexity, int] = {
    "simple": 5,
    "medium": 10,
    "complex": 15,
}


def dev_cluster_config(developers: int) -> tuple[int, int]:
    """Number of dev clusters and workers per cluster, given developer count.

    - 1-3 developers   → 1 cluster, 2 workers
    - 4 developers     → 1 cluster, 4 workers
    - 5-10 developers  → 2 clusters, 4 workers each
    - 11-15            → 3 clusters, 4 workers
    - 16-20            → 4 clusters, 4 workers
    - Every additional 5 developers adds one more 4-worker cluster.
    """
    if developers <= 0:
        return 0, 0
    if developers <= 3:
        return 1, 2
    if developers == 4:
        return 1, 4
    if developers <= 10:
        return 2, 4
    extra = ((developers - 11) // 5) + 1
    return 2 + extra, 4


class EtlDevSizingIn(BaseModel):
    developers: int = Field(ge=0, le=10_000, description="Number of developers on the ETL workload")
    hours_per_day: float = Field(gt=0, le=24, description="Active dev hours per developer per day")
    days_per_month: int = Field(gt=0, le=31, description="Dev working days per month")
    months: int = Field(default=6, gt=0, le=120, description="Number of dev months to size")
    region: str = Field(
        default=DEFAULT_REGION,
        description="AWS region code for i3.2xlarge list-price lookup.",
    )


class EtlDevSizingOut(BaseModel):
    developers: int
    num_clusters: int
    workers_per_cluster: int
    cluster_dbu_per_hour: float  # per cluster
    total_dbu_per_hour: float  # across all clusters
    dbus_per_month: float
    # Pricing (dev uses All-Purpose @ $0.50/DBU and i3.2xlarge for driver + workers)
    monthly_dbu_cost: float
    aws_hourly_per_node: float
    aws_monthly: float
    monthly_cost: float       # DBU + AWS combined
    months: int
    total_dbu_cost: float     # monthly_dbu_cost × months (back-compat)
    total_cost: float         # monthly_cost × months (DBU + AWS combined)


def calculate_etl_dev_sizing(inp: EtlDevSizingIn) -> EtlDevSizingOut:
    num_clusters, workers_per_cluster = dev_cluster_config(inp.developers)
    cluster_dbu_per_hour = DRIVER_DBUS + (DBUS_PER_NODE * workers_per_cluster)
    total_dbu_per_hour = cluster_dbu_per_hour * num_clusters
    dbus_per_month = total_dbu_per_hour * inp.hours_per_day * inp.days_per_month
    monthly_dbu_cost = dbus_per_month * ALL_PURPOSE_DBU_PRICE

    # AWS: i3.2xlarge for driver + each worker, billed for every cluster every hour up
    aws_hourly = hourly_price(inp.region, "i3.2xlarge")
    nodes_per_cluster = 1 + workers_per_cluster
    aws_monthly = (
        aws_hourly * nodes_per_cluster * num_clusters
        * inp.hours_per_day * inp.days_per_month
    )
    monthly_cost = monthly_dbu_cost + aws_monthly

    return EtlDevSizingOut(
        developers=inp.developers,
        num_clusters=num_clusters,
        workers_per_cluster=workers_per_cluster,
        cluster_dbu_per_hour=cluster_dbu_per_hour,
        total_dbu_per_hour=total_dbu_per_hour,
        dbus_per_month=dbus_per_month,
        monthly_dbu_cost=monthly_dbu_cost,
        aws_hourly_per_node=aws_hourly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        months=inp.months,
        total_dbu_cost=monthly_dbu_cost * inp.months,
        total_cost=monthly_cost * inp.months,
    )


class EtlSizingIn(BaseModel):
    complexity: Complexity = Field(description="Workload complexity bucket")
    input_gb: float = Field(gt=0, le=10_000_000, description="Data processed per run in GB at month 1")
    jobs_per_day: int = Field(gt=0, le=10_000, description="Number of ETL jobs per day")
    production_days_per_month: int = Field(
        gt=0, le=31, description="Production days per month"
    )
    runtime_sla_minutes: Optional[float] = Field(
        default=None, gt=0, le=10_080, description="Optional target runtime SLA in minutes (≤ 1 week)"
    )
    months: int = Field(default=24, gt=0, le=120, description="Number of prod months to size")
    annual_data_growth_pct: float = Field(
        default=0,
        ge=0,
        le=500,
        description=(
            "Annual data growth as a percentage (0–500). "
            "E.g. 50 = data is 1.5x larger after 12 months. "
            "Used to compound monthly cost as data volume increases."
        ),
    )
    region: str = Field(
        default=DEFAULT_REGION,
        description="AWS region code for i3.2xlarge list-price lookup.",
    )


class EtlSizingOut(BaseModel):
    chosen_workers: int
    target_minutes: float
    target_minutes_source: Literal["user_sla", "default_by_complexity"]

    # Intermediate calcs
    input_mb: float
    partitions: float
    spark_slots: int
    iterations: float
    complexity_seconds: int

    # Runtime
    runtime_minutes: float
    runtime_hours: float

    # DBUs
    cluster_dbu_per_hour: float
    dbus_per_run: float
    dbus_per_month: float

    # Cost (Jobs Compute Classic Enterprise + i3.2xlarge driver/workers)
    dbu_monthly: float            # month 1 DBU cost
    aws_hourly_per_node: float
    aws_monthly: float            # month 1 AWS EC2 cost (driver + workers)
    monthly_cost: float           # month 1 total (DBU + AWS); later months compound
    annual_data_growth_pct: float
    monthly_growth_factor: float  # = (1 + annual_growth)^(1/12)
    final_month_cost: float       # month = `months` cost (i.e. last month projected)
    months: int
    total_cost: float             # geometric sum across `months` of growing monthly_cost


def monthly_growth_factor(annual_pct: float) -> float:
    """Annual % growth → monthly compounding factor. 50% → ~1.0344."""
    return (1.0 + annual_pct / 100.0) ** (1.0 / 12.0)


def growth_geometric_total(monthly_cost: float, months: int, factor: float) -> float:
    """Sum of month_1 × factor^0 + month_1 × factor^1 + ... + month_1 × factor^(months-1).

    Reduces to monthly_cost × months when factor == 1 (no growth).
    """
    if months <= 0:
        return 0.0
    if abs(factor - 1.0) < 1e-12:
        return monthly_cost * months
    return monthly_cost * (factor**months - 1.0) / (factor - 1.0)


def calculate_etl_sizing(inp: EtlSizingIn) -> EtlSizingOut:
    complexity_seconds = COMPLEXITY_SECONDS[inp.complexity]

    input_mb = inp.input_gb * 1024
    partitions = input_mb / PARTITION_MB

    # Pick a target runtime — either the user's SLA or a sensible default per complexity.
    if inp.runtime_sla_minutes is not None and inp.runtime_sla_minutes > 0:
        target_minutes = inp.runtime_sla_minutes
        target_source: Literal["user_sla", "default_by_complexity"] = "user_sla"
    else:
        target_minutes = DEFAULT_TARGET_MINUTES[inp.complexity]
        target_source = "default_by_complexity"

    # Decide worker count so the workload fits within the target runtime.
    # We size for month 1's data volume — cluster shape stays fixed; cost
    # grows month-over-month with data volume via the growth factor.
    allowed_iterations = (target_minutes * 60) / complexity_seconds
    required_slots = partitions / allowed_iterations if allowed_iterations > 0 else partitions
    chosen_workers = max(1, ceil(required_slots / CORES_PER_NODE))

    spark_slots = chosen_workers * CORES_PER_NODE
    iterations = partitions / spark_slots

    runtime_minutes = iterations * complexity_seconds / 60
    runtime_hours = runtime_minutes / 60

    cluster_dbu_per_hour = DRIVER_DBUS + (DBUS_PER_NODE * chosen_workers)
    dbus_per_run = cluster_dbu_per_hour * runtime_hours
    dbus_per_month = dbus_per_run * inp.jobs_per_day * inp.production_days_per_month

    dbu_monthly = dbus_per_month * CLASSIC_DBU_PRICE

    # AWS: ETL uses i3.2xlarge for both driver and workers.
    # AWS scales linearly with data (runtime grows with data), so we compound
    # the combined DBU+AWS monthly cost by the growth factor.
    aws_hourly = hourly_price(inp.region, "i3.2xlarge")
    nodes_per_run = 1 + chosen_workers
    aws_monthly = (
        aws_hourly * nodes_per_run * runtime_hours
        * inp.jobs_per_day * inp.production_days_per_month
    )
    monthly_cost = dbu_monthly + aws_monthly

    # Apply annual data growth: data (and therefore DBUs, AWS, total) compound
    # month-over-month by the 12th root of the annual factor.
    m_factor = monthly_growth_factor(inp.annual_data_growth_pct)
    final_month_cost = monthly_cost * (m_factor ** (inp.months - 1))
    total = growth_geometric_total(monthly_cost, inp.months, m_factor)

    return EtlSizingOut(
        chosen_workers=chosen_workers,
        target_minutes=target_minutes,
        target_minutes_source=target_source,
        input_mb=input_mb,
        partitions=partitions,
        spark_slots=spark_slots,
        iterations=iterations,
        complexity_seconds=complexity_seconds,
        runtime_minutes=runtime_minutes,
        runtime_hours=runtime_hours,
        cluster_dbu_per_hour=cluster_dbu_per_hour,
        dbus_per_run=dbus_per_run,
        dbus_per_month=dbus_per_month,
        dbu_monthly=dbu_monthly,
        aws_hourly_per_node=aws_hourly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        annual_data_growth_pct=inp.annual_data_growth_pct,
        monthly_growth_factor=m_factor,
        final_month_cost=final_month_cost,
        months=inp.months,
        total_cost=total,
    )
