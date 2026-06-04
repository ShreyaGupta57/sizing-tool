"""UC-backed pricing registry.

Loads three Unity Catalog tables at app startup using the app's service
principal + a SQL warehouse:

  - aws_region_prices       (i3 family $/hr per region)
  - warehouse_prices        (DBU/hr, list DBU $, Barclays discount, $/hr)
  - warehouse_cluster_shapes (driver instance + worker count per size)

On startup the app calls `bootstrap_registry`, which:
  1. Ensures the catalog.schema exists.
  2. Ensures the three tables exist (DDL is idempotent).
  3. Upserts canonical rows from `pricing_seed.py` so the deployed app
     always matches code. Edit `pricing_seed.py` and restart to change
     prices — no manual SQL required.
  4. Loads everything into an in-memory `PricingRegistry`.

Config is env-driven (`PricingConfig`) so any deployer can point the
app at their own catalog/schema/warehouse without changing code.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncGenerator, Literal, cast

from databricks.sdk import WorkspaceClient
from databricks.sdk.service.sql import StatementState
from fastapi import FastAPI, Request
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from . import pricing_seed
from .core._base import LifespanDependency
from .core._config import logger

WarehouseSize = Literal["small", "medium", "large", "4x-large"]


class PricingConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="")

    warehouse_id: str = Field(
        description="SQL Warehouse ID used to read pricing tables",
        validation_alias="DATABRICKS_SQL_WAREHOUSE_ID",
    )
    catalog: str = Field(
        default="main",
        validation_alias="SIZING_TOOL_PRICING_CATALOG",
    )
    schema_name: str = Field(
        default="sizing_tool",
        validation_alias="SIZING_TOOL_PRICING_SCHEMA",
    )


class RegionRow(BaseModel):
    code: str
    label: str
    i3_2xlarge_hourly_usd: float
    i3_4xlarge_hourly_usd: float
    i3_8xlarge_hourly_usd: float
    i3_16xlarge_hourly_usd: float


class WarehousePriceRow(BaseModel):
    warehouse_size: WarehouseSize
    size_label: str
    dbu_per_hour: float
    list_dbu_price: float
    barclays_discount: float
    cost_per_hour: float


class ClusterShapeRow(BaseModel):
    warehouse_size: WarehouseSize
    driver_instance: str
    workers: int


class PricingRegistry(BaseModel):
    regions: dict[str, RegionRow]
    warehouse_prices: dict[WarehouseSize, WarehousePriceRow]
    cluster_shapes: dict[WarehouseSize, ClusterShapeRow]

    def hourly_price(self, region_code: str, instance: str = "i3.2xlarge") -> float:
        key_map = {
            "i3.2xlarge": "i3_2xlarge_hourly_usd",
            "i3.4xlarge": "i3_4xlarge_hourly_usd",
            "i3.8xlarge": "i3_8xlarge_hourly_usd",
            "i3.16xlarge": "i3_16xlarge_hourly_usd",
        }
        attr = key_map.get(instance, "i3_2xlarge_hourly_usd")
        row = self.regions.get(region_code) or self.regions.get(DEFAULT_REGION)
        if row is None:
            return 0.0
        return float(getattr(row, attr))

    def region_label(self, region_code: str) -> str:
        row = self.regions.get(region_code)
        return row.label if row else region_code


DEFAULT_REGION = "eu-west-2"  # London — Barclays HQ


_REGISTRY: PricingRegistry | None = None


def get_pricing() -> PricingRegistry:
    if _REGISTRY is None:
        raise RuntimeError(
            "PricingRegistry not initialized — did the lifespan dependency run?"
        )
    return _REGISTRY


def _qident(s: str) -> str:
    """Backtick-quote a SQL identifier; escape any existing backticks."""
    return "`" + s.replace("`", "``") + "`"


def _qstr(s: str) -> str:
    """Single-quote a SQL string literal; escape single quotes."""
    return "'" + s.replace("'", "''") + "'"


def _fqn(cfg: PricingConfig, table: str) -> str:
    return f"{_qident(cfg.catalog)}.{_qident(cfg.schema_name)}.{_qident(table)}"


def _exec(ws: WorkspaceClient, warehouse_id: str, sql: str) -> list[list[str]]:
    """Execute one SQL statement and return rows (empty list for DDL/DML)."""
    resp = ws.statement_execution.execute_statement(
        warehouse_id=warehouse_id,
        statement=sql,
        wait_timeout="50s",
    )
    if resp.status and resp.status.state != StatementState.SUCCEEDED:
        err = resp.status.error.message if resp.status.error else "unknown error"
        raise RuntimeError(f"SQL failed: {err}\nstatement: {sql}")
    if not resp.result or not resp.result.data_array:
        return []
    return resp.result.data_array


def _bootstrap_schema(ws: WorkspaceClient, cfg: PricingConfig) -> None:
    """Create catalog.schema + tables if they don't exist, then insert any
    seed rows that are missing.

    The MERGE clauses only INSERT new rows (no WHEN MATCHED UPDATE), so once
    a row exists in UC it is the source of truth — manual edits to the
    pricing tables in Unity Catalog will survive across app restarts and
    take precedence over `pricing_seed.py`. To force a refresh from the seed,
    delete the offending UC rows (or the whole table) and restart the app.
    """
    schema_fqn = f"{_qident(cfg.catalog)}.{_qident(cfg.schema_name)}"
    _exec(ws, cfg.warehouse_id, f"CREATE SCHEMA IF NOT EXISTS {schema_fqn}")

    # --- aws_region_prices ---
    _exec(ws, cfg.warehouse_id, f"""
        CREATE TABLE IF NOT EXISTS {_fqn(cfg, 'aws_region_prices')} (
            region_code            STRING NOT NULL,
            region_label           STRING NOT NULL,
            i3_2xlarge_hourly_usd  DOUBLE NOT NULL,
            i3_4xlarge_hourly_usd  DOUBLE NOT NULL,
            i3_8xlarge_hourly_usd  DOUBLE NOT NULL,
            i3_16xlarge_hourly_usd DOUBLE NOT NULL
        ) USING DELTA
    """)
    region_values = ",\n            ".join(
        f"({_qstr(r.code)}, {_qstr(r.label)}, {r.i3_2xlarge}, "
        f"{r.i3_4xlarge}, {r.i3_8xlarge}, {r.i3_16xlarge})"
        for r in pricing_seed.AWS_REGIONS
    )
    _exec(ws, cfg.warehouse_id, f"""
        MERGE INTO {_fqn(cfg, 'aws_region_prices')} AS t
        USING (
            SELECT * FROM VALUES
            {region_values}
            AS v(region_code, region_label, i3_2xlarge_hourly_usd,
                 i3_4xlarge_hourly_usd, i3_8xlarge_hourly_usd, i3_16xlarge_hourly_usd)
        ) AS s
        ON t.region_code = s.region_code
        WHEN NOT MATCHED THEN INSERT *
    """)

    # --- warehouse_prices ---
    _exec(ws, cfg.warehouse_id, f"""
        CREATE TABLE IF NOT EXISTS {_fqn(cfg, 'warehouse_prices')} (
            warehouse_size    STRING NOT NULL,
            size_label        STRING NOT NULL,
            dbu_per_hour      DOUBLE NOT NULL,
            list_dbu_price    DOUBLE NOT NULL,
            barclays_discount DOUBLE NOT NULL,
            cost_per_hour     DOUBLE NOT NULL
        ) USING DELTA
    """)
    price_values = ",\n            ".join(
        f"({_qstr(p.warehouse_size)}, {_qstr(p.size_label)}, {p.dbu_per_hour}, "
        f"{p.list_dbu_price}, {p.barclays_discount}, {p.cost_per_hour})"
        for p in pricing_seed.WAREHOUSE_PRICES
    )
    _exec(ws, cfg.warehouse_id, f"""
        MERGE INTO {_fqn(cfg, 'warehouse_prices')} AS t
        USING (
            SELECT * FROM VALUES
            {price_values}
            AS v(warehouse_size, size_label, dbu_per_hour, list_dbu_price,
                 barclays_discount, cost_per_hour)
        ) AS s
        ON t.warehouse_size = s.warehouse_size
        WHEN NOT MATCHED THEN INSERT *
    """)

    # --- warehouse_cluster_shapes ---
    _exec(ws, cfg.warehouse_id, f"""
        CREATE TABLE IF NOT EXISTS {_fqn(cfg, 'warehouse_cluster_shapes')} (
            warehouse_size  STRING NOT NULL,
            driver_instance STRING NOT NULL,
            workers         INT    NOT NULL
        ) USING DELTA
    """)
    shape_values = ",\n            ".join(
        f"({_qstr(s.warehouse_size)}, {_qstr(s.driver_instance)}, {s.workers})"
        for s in pricing_seed.CLUSTER_SHAPES
    )
    _exec(ws, cfg.warehouse_id, f"""
        MERGE INTO {_fqn(cfg, 'warehouse_cluster_shapes')} AS t
        USING (
            SELECT * FROM VALUES
            {shape_values}
            AS v(warehouse_size, driver_instance, workers)
        ) AS s
        ON t.warehouse_size = s.warehouse_size
        WHEN NOT MATCHED THEN INSERT *
    """)



def _load_registry(ws: WorkspaceClient, cfg: PricingConfig) -> PricingRegistry:
    region_rows = _exec(
        ws,
        cfg.warehouse_id,
        f"SELECT region_code, region_label, i3_2xlarge_hourly_usd, "
        f"i3_4xlarge_hourly_usd, i3_8xlarge_hourly_usd, i3_16xlarge_hourly_usd "
        f"FROM {_fqn(cfg, 'aws_region_prices')}",
    )
    regions: dict[str, RegionRow] = {
        r[0]: RegionRow(
            code=r[0],
            label=r[1],
            i3_2xlarge_hourly_usd=float(r[2]),
            i3_4xlarge_hourly_usd=float(r[3]),
            i3_8xlarge_hourly_usd=float(r[4]),
            i3_16xlarge_hourly_usd=float(r[5]),
        )
        for r in region_rows
    }

    price_rows = _exec(
        ws,
        cfg.warehouse_id,
        f"SELECT warehouse_size, size_label, dbu_per_hour, list_dbu_price, "
        f"barclays_discount, cost_per_hour "
        f"FROM {_fqn(cfg, 'warehouse_prices')}",
    )
    warehouse_prices: dict[WarehouseSize, WarehousePriceRow] = {
        cast(WarehouseSize, r[0]): WarehousePriceRow(
            warehouse_size=cast(WarehouseSize, r[0]),
            size_label=r[1],
            dbu_per_hour=float(r[2]),
            list_dbu_price=float(r[3]),
            barclays_discount=float(r[4]),
            cost_per_hour=float(r[5]),
        )
        for r in price_rows
    }

    shape_rows = _exec(
        ws,
        cfg.warehouse_id,
        f"SELECT warehouse_size, driver_instance, workers "
        f"FROM {_fqn(cfg, 'warehouse_cluster_shapes')}",
    )
    cluster_shapes: dict[WarehouseSize, ClusterShapeRow] = {
        cast(WarehouseSize, r[0]): ClusterShapeRow(
            warehouse_size=cast(WarehouseSize, r[0]),
            driver_instance=r[1],
            workers=int(r[2]),
        )
        for r in shape_rows
    }

    return PricingRegistry(
        regions=regions,
        warehouse_prices=warehouse_prices,
        cluster_shapes=cluster_shapes,
    )


def bootstrap_registry(ws: WorkspaceClient, cfg: PricingConfig) -> PricingRegistry:
    """Create + seed + load. Public so a script can re-run it manually."""
    logger.info(
        f"Bootstrapping pricing tables in {cfg.catalog}.{cfg.schema_name} "
        f"via warehouse {cfg.warehouse_id}"
    )
    _bootstrap_schema(ws, cfg)
    registry = _load_registry(ws, cfg)
    logger.info(
        f"Loaded pricing: {len(registry.regions)} regions, "
        f"{len(registry.warehouse_prices)} warehouse sizes, "
        f"{len(registry.cluster_shapes)} cluster shapes"
    )
    return registry


class _PricingDependency(LifespanDependency):
    @asynccontextmanager
    async def lifespan(self, app: FastAPI) -> AsyncGenerator[None, None]:
        global _REGISTRY
        cfg = PricingConfig()  # ty: ignore[missing-argument]
        ws: WorkspaceClient = app.state.workspace_client
        registry = bootstrap_registry(ws, cfg)
        app.state.pricing = registry
        _REGISTRY = registry
        yield

    @staticmethod
    def __call__(request: Request) -> PricingRegistry:
        return request.app.state.pricing
