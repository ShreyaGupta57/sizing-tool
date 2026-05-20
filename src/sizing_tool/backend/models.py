from math import ceil
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .. import __version__


class VersionOut(BaseModel):
    version: str

    @classmethod
    def from_metadata(cls):
        return cls(version=__version__)


# --- ETL sizing ---

Complexity = Literal["simple", "medium", "complex"]
ComputeMode = Literal["classic", "serverless"]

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
SERVERLESS_DBU_PRICE = 0.34


class EtlSizingIn(BaseModel):
    compute_mode: ComputeMode = Field(description="Classic or serverless compute")
    complexity: Complexity = Field(description="Workload complexity bucket")
    input_gb: float = Field(gt=0, description="Data processed per run in GB")
    jobs_per_day: int = Field(gt=0, description="Number of ETL jobs per day")
    worker_nodes: int = Field(gt=0, description="Number of i3.2xlarge workers")
    production_days_per_month: int = Field(
        gt=0, le=31, description="Production days per month"
    )
    runtime_sla_minutes: Optional[float] = Field(
        default=None, gt=0, description="Optional target runtime SLA in minutes"
    )


class EtlSizingOut(BaseModel):
    # Recommendations
    recommended_compute_mode: ComputeMode
    suggested_workers: Optional[int]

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

    # Costs
    monthly_classic_cost: float
    monthly_serverless_cost: float
    monthly_cost: float  # Based on selected compute_mode


def calculate_etl_sizing(inp: EtlSizingIn) -> EtlSizingOut:
    complexity_seconds = COMPLEXITY_SECONDS[inp.complexity]

    input_mb = inp.input_gb * 1024
    partitions = input_mb / PARTITION_MB
    spark_slots = inp.worker_nodes * CORES_PER_NODE
    iterations = partitions / spark_slots

    runtime_minutes = iterations * complexity_seconds / 60
    runtime_hours = runtime_minutes / 60

    cluster_dbu_per_hour = DRIVER_DBUS + (DBUS_PER_NODE * inp.worker_nodes)
    dbus_per_run = cluster_dbu_per_hour * runtime_hours
    dbus_per_month = dbus_per_run * inp.jobs_per_day * inp.production_days_per_month

    monthly_classic_cost = dbus_per_month * CLASSIC_DBU_PRICE
    monthly_serverless_cost = dbus_per_month * SERVERLESS_DBU_PRICE
    monthly_cost = (
        monthly_classic_cost if inp.compute_mode == "classic" else monthly_serverless_cost
    )

    recommended_compute_mode: ComputeMode = (
        "serverless" if inp.jobs_per_day > 96 else "classic"
    )

    suggested_workers: Optional[int] = None
    if inp.runtime_sla_minutes is not None and inp.runtime_sla_minutes > 0:
        allowed_iterations = (inp.runtime_sla_minutes * 60) / complexity_seconds
        if allowed_iterations > 0:
            required_slots = partitions / allowed_iterations
            suggested_workers = max(1, ceil(required_slots / CORES_PER_NODE))

    return EtlSizingOut(
        recommended_compute_mode=recommended_compute_mode,
        suggested_workers=suggested_workers,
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
        monthly_classic_cost=monthly_classic_cost,
        monthly_serverless_cost=monthly_serverless_cost,
        monthly_cost=monthly_cost,
    )
