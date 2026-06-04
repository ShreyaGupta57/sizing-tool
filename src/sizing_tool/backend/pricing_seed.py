"""Canonical seed data for the UC-backed pricing registry.

This module is the single source of truth for AWS region prices, SQL
warehouse DBU pricing + Barclays discount, and warehouse cluster shapes.

On app startup, `pricing.bootstrap_registry()` will create the schema +
tables in the configured catalog (if missing) and upsert these rows so
the deployed app always matches the code. To change prices, edit this
file and restart the app — no manual SQL needed.
"""

from __future__ import annotations

from typing import Literal, NamedTuple

WarehouseSize = Literal["small", "medium", "large", "4x-large"]
GpuTrainingTier = Literal["small", "medium", "large"]
CpuTrainingTier = Literal["small", "medium", "large"]
TrainingCompute = Literal["cpu", "gpu"]
ServingCompute = Literal["cpu", "gpu"]
ServingTier = Literal["small", "medium", "large", "xl", "2xl"]
MlModelType = Literal["classical", "deep_learning", "llm_finetune", "embeddings"]


class RegionSeed(NamedTuple):
    code: str
    label: str
    i3_2xlarge: float
    i3_4xlarge: float
    i3_8xlarge: float
    i3_16xlarge: float


class WarehousePriceSeed(NamedTuple):
    warehouse_size: WarehouseSize
    size_label: str
    dbu_per_hour: float
    list_dbu_price: float
    barclays_discount: float
    cost_per_hour: float


class ClusterShapeSeed(NamedTuple):
    warehouse_size: WarehouseSize
    driver_instance: str
    workers: int


# AWS i3 family list price, USD/hr, Linux, on-demand. Source: customer-supplied
# AWS price table (May 2026). Barclays discount NOT applied here.
AWS_REGIONS: list[RegionSeed] = [
    RegionSeed("af-south-1",     "Africa (Cape Town)",        0.8200, 1.6400, 3.2800, 6.5600),
    RegionSeed("ap-east-1",      "Asia Pacific (Hong Kong)",  0.8240, 1.6480, 3.2960, 6.5920),
    # ap-east-2 (Taipei) intentionally omitted — AWS does not offer the i3
    # family in that region, so any quote here would be invalid.
    RegionSeed("ap-northeast-1", "Asia Pacific (Tokyo)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-northeast-2", "Asia Pacific (Seoul)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-northeast-3", "Asia Pacific (Osaka)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-south-1",     "Asia Pacific (Mumbai)",     0.7080, 1.4160, 2.8320, 5.6640),
    RegionSeed("ap-south-2",     "Asia Pacific (Hyderabad)",  0.7080, 1.4160, 2.8320, 5.6640),
    RegionSeed("ap-southeast-1", "Asia Pacific (Singapore)",  0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-2", "Asia Pacific (Sydney)",     0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-3", "Asia Pacific (Jakarta)",    0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-4", "Asia Pacific (Melbourne)",  0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ca-central-1",   "Canada (Central)",          0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-central-1",   "EU (Frankfurt)",            0.7440, 1.4880, 2.9760, 5.9520),
    RegionSeed("eu-central-2",   "EU (Zurich)",               0.8180, 1.6370, 3.2740, 6.5470),
    RegionSeed("eu-north-1",     "EU (Stockholm)",            0.6520, 1.3040, 2.6080, 5.2160),
    RegionSeed("eu-south-1",     "EU (Milan)",                0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("eu-south-2",     "EU (Spain)",                0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-west-1",      "EU (Ireland)",              0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-west-2",      "EU (London)",               0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("eu-west-3",      "EU (Paris)",                0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("il-central-1",   "Israel (Tel Aviv)",         0.7220, 1.4450, 2.8900, 5.7790),
    RegionSeed("me-central-1",   "Middle East (UAE)",         0.7570, 1.5140, 3.0270, 6.0540),
    RegionSeed("me-south-1",     "Middle East (Bahrain)",     0.7570, 1.5140, 3.0270, 6.0540),
    RegionSeed("sa-east-1",      "South America (São Paulo)", 0.9960, 1.9920, 3.9840, 7.9680),
    RegionSeed("us-east-1",      "US East (N. Virginia)",     0.6240, 1.2480, 2.4960, 4.9920),
    RegionSeed("us-east-2",      "US East (Ohio)",            0.6240, 1.2480, 2.4960, 4.9920),
    RegionSeed("us-gov-east-1",  "AWS GovCloud (US-East)",    0.7520, 1.5040, 3.0080, 6.0160),
    RegionSeed("us-west-1",      "US West (N. California)",   0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("us-west-2",      "US West (Oregon)",          0.6240, 1.2480, 2.4960, 4.9920),
]


# SQL Warehouse Pro DBU pricing. `cost_per_hour` is the post-Barclays-discount
# $/hr per cluster (i.e. dbu_per_hour * list_dbu_price * (1 - barclays_discount)).
WAREHOUSE_PRICES: list[WarehousePriceSeed] = [
    WarehousePriceSeed("small",    "Small",     12, 0.74, 0.21,   7.02),
    WarehousePriceSeed("medium",   "Medium",    24, 0.74, 0.21,  14.03),
    WarehousePriceSeed("large",    "Large",     40, 0.74, 0.21,  23.38),
    # Pro doesn't ship X-Large or 2X-Large — those sizes round up to 4XL.
    WarehousePriceSeed("4x-large", "4X-Large", 528, 0.74, 0.21, 308.67),
]


# Cluster make-up per warehouse size. Workers are always i3.2xlarge.
CLUSTER_SHAPES: list[ClusterShapeSeed] = [
    ClusterShapeSeed("small",    "i3.4xlarge",    4),
    ClusterShapeSeed("medium",   "i3.8xlarge",    8),
    ClusterShapeSeed("large",    "i3.8xlarge",   16),
    ClusterShapeSeed("4x-large", "i3.16xlarge", 256),
]


# ---------------------------------------------------------------------
# AI / ML pricing
# ---------------------------------------------------------------------


class GpuTrainingTierSeed(NamedTuple):
    tier: GpuTrainingTier
    label: str
    gpu_model: str          # e.g. "A10G", "A100", "H100"
    instance_family: str    # e.g. "g5.2xlarge", "p4d.24xlarge"
    gpus_per_instance: int
    aws_hourly_per_gpu: float   # USD/hr per GPU at list (Linux on-demand)
    dbu_per_hour_per_gpu: float # GPU Jobs Compute DBUs/hr per GPU
    list_dbu_price: float       # GPU Jobs DBU price (per DBU, USD list)


class ServingTierSeed(NamedTuple):
    compute: ServingCompute     # "cpu" or "gpu"
    tier: ServingTier
    label: str
    min_concurrency: int        # min provisioned concurrency at this tier
    max_concurrency: int        # max provisioned concurrency at this tier
    dbu_per_hour_at_max: float  # DBUs/hr for the tier when active
    max_model_gb: float         # max model size this tier handles (GPU only; 0 for CPU)
    list_dbu_price: float       # Model Serving DBU price (per DBU, USD list)


# CPU training tiers — for classical ML (xgboost, sklearn, etc.) and small
# fine-tuning runs that don't need GPUs. Uses Databricks Jobs Compute pricing
# on i3 worker nodes; AWS prices are us-east-1 list. `workers_per_run` is the
# number of worker nodes per training job (1 for single-node, >1 for
# distributed training like Spark XGBoost).
class CpuTrainingTierSeed(NamedTuple):
    tier: CpuTrainingTier
    label: str
    instance_family: str
    workers_per_run: int
    aws_hourly_per_worker: float
    dbu_per_hour_per_worker: float
    list_dbu_price: float


CPU_TRAINING_TIERS: list[CpuTrainingTierSeed] = [
    CpuTrainingTierSeed(
        "small",  "Small (i3.2xlarge — single node)",  "i3.2xlarge",
        workers_per_run=1, aws_hourly_per_worker=0.624,
        dbu_per_hour_per_worker=0.50, list_dbu_price=0.15,
    ),
    CpuTrainingTierSeed(
        "medium", "Medium (i3.4xlarge — single node)", "i3.4xlarge",
        workers_per_run=1, aws_hourly_per_worker=1.248,
        dbu_per_hour_per_worker=1.00, list_dbu_price=0.15,
    ),
    CpuTrainingTierSeed(
        "large",  "Large (i3.4xlarge × 4 — distributed)", "i3.4xlarge",
        workers_per_run=4, aws_hourly_per_worker=1.248,
        dbu_per_hour_per_worker=1.00, list_dbu_price=0.15,
    ),
]


# GPU training (model training / fine-tuning) tiers.
# DBU/hr per GPU come from Databricks' GPU Jobs Compute pricing
# (https://www.databricks.com/product/pricing/model-serving). AWS hourly is
# list on-demand. No customer discount is applied to ML rates.
GPU_TRAINING_TIERS: list[GpuTrainingTierSeed] = [
    GpuTrainingTierSeed(
        "small",  "Small (A10G — g5.2xlarge)",  "A10G",  "g5.2xlarge",
        gpus_per_instance=1, aws_hourly_per_gpu=1.21,
        dbu_per_hour_per_gpu=20.0, list_dbu_price=0.07,
    ),
    GpuTrainingTierSeed(
        "medium", "Medium (A100 40GB — p4d.24xlarge)", "A100", "p4d.24xlarge",
        gpus_per_instance=8, aws_hourly_per_gpu=4.10,
        dbu_per_hour_per_gpu=67.3, list_dbu_price=0.07,
    ),
    GpuTrainingTierSeed(
        "large",  "Large (H100 — p5.48xlarge)",  "H100", "p5.48xlarge",
        gpus_per_instance=8, aws_hourly_per_gpu=12.25,
        dbu_per_hour_per_gpu=78.5, list_dbu_price=0.07,
    ),
]


# CPU Model Serving tiers — concurrency bands from the official docs
# (Small: 0-4, Medium: 8-16, Large: 16-64 concurrent requests). DBU/hr are
# the published Databricks Model Serving rates ($0.07/DBU list).
CPU_SERVING_TIERS: list[ServingTierSeed] = [
    ServingTierSeed("cpu", "small",  "Small (0-4 concurrent)",     min_concurrency=1,  max_concurrency=4,   dbu_per_hour_at_max=1.0,   max_model_gb=0.0, list_dbu_price=0.07),
    ServingTierSeed("cpu", "medium", "Medium (8-16 concurrent)",   min_concurrency=8,  max_concurrency=16,  dbu_per_hour_at_max=4.0,   max_model_gb=0.0, list_dbu_price=0.07),
    ServingTierSeed("cpu", "large",  "Large (16-64 concurrent)",   min_concurrency=16, max_concurrency=64,  dbu_per_hour_at_max=16.0,  max_model_gb=0.0, list_dbu_price=0.07),
    ServingTierSeed("cpu", "xl",     "X-Large (64-256 concurrent)",min_concurrency=64, max_concurrency=256, dbu_per_hour_at_max=64.0,  max_model_gb=0.0, list_dbu_price=0.07),
]


# GPU Model Serving tiers — DBU/hr from Databricks' published Model Serving
# rates. Concurrency limits and model-size caps follow Databricks workload
# types (GPU_SMALL T4, GPU_MEDIUM A10G x1, MULTIGPU_MEDIUM A10G x4,
# GPU_MEDIUM_8 A10G x8, GPU_LARGE_8 A100x8 40GB).
GPU_SERVING_TIERS: list[ServingTierSeed] = [
    ServingTierSeed("gpu", "small",  "GPU_SMALL (T4 — ≤10 GB model)",        min_concurrency=1, max_concurrency=8,   dbu_per_hour_at_max=10.48,  max_model_gb=10.0,  list_dbu_price=0.07),
    ServingTierSeed("gpu", "medium", "GPU_MEDIUM (A10G x1 — ≤20 GB model)",  min_concurrency=1, max_concurrency=16,  dbu_per_hour_at_max=20.00,  max_model_gb=20.0,  list_dbu_price=0.07),
    ServingTierSeed("gpu", "large",  "MULTIGPU_MEDIUM (A10G x4 — ≤80 GB)",   min_concurrency=1, max_concurrency=32,  dbu_per_hour_at_max=112.00, max_model_gb=80.0,  list_dbu_price=0.07),
    ServingTierSeed("gpu", "xl",     "GPU_MEDIUM_8 (A10G x8 — ≤160 GB)",     min_concurrency=1, max_concurrency=64,  dbu_per_hour_at_max=290.80, max_model_gb=160.0, list_dbu_price=0.07),
]
