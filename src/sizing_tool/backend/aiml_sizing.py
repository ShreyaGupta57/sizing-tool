"""AI / ML sizing: Model Training and Real-Time Model Serving.

These are paired workloads: a team trains/retrains models on GPU clusters,
then serves them via Model Serving endpoints.  Training is "dev-like"
(periodic GPU jobs), Serving is "prod-like" (long-running endpoint).

Inputs are designed to map directly to questions a customer can answer:
- Model type (classical ML, deep learning, LLM fine-tuning, embeddings)
- Number of models trained/retrained regularly
- Retraining cadence (continuous, daily, weekly, monthly, quarterly, once)
- Training data size per model (GB) — auto-suggests GPU tier + hours/run
- Production serving: QPS, latency, uptime, CPU vs GPU

Tier picks and DBU rates come from the UC-backed PricingRegistry. Edit
`pricing_seed.py` to adjust.
"""

from __future__ import annotations

from math import ceil
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .pricing import (
    DEFAULT_REGION,
    GpuTrainingTier,
    ServingCompute,
    ServingTierLit,
    ServingTierRow,
    get_pricing,
)
from .regions import hourly_price

# ----------------------------------------------------------------------
# Domain enums
# ----------------------------------------------------------------------

MlModelType = Literal["classical", "deep_learning", "llm_finetune", "embeddings"]
RetrainCadence = Literal["continuous", "daily", "weekly", "monthly", "quarterly", "once"]


# Approx runs-per-month for each cadence. "once" → handled by training_period_months.
_CADENCE_RUNS_PER_MONTH: dict[RetrainCadence, float] = {
    "continuous": 30.0,
    "daily": 30.0,
    "weekly": 4.33,
    "monthly": 1.0,
    "quarterly": 1.0 / 3.0,
    "once": 0.0,  # treated specially — one run over the whole training period
}


# Model-type → default GPU tier (user can override via the tier field).
_MODEL_TYPE_DEFAULT_TIER: dict[MlModelType, GpuTrainingTier] = {
    "classical": "small",
    "deep_learning": "small",
    "embeddings": "medium",
    "llm_finetune": "large",
}


def runs_per_month(cadence: RetrainCadence, training_period_months: int) -> float:
    """Convert retraining cadence to a monthly run rate.

    'once' is special: one run spread over the entire training period
    (i.e. `1 / training_period_months` runs per month). All others use the
    fixed table above.
    """
    if cadence == "once":
        return 1.0 / max(training_period_months, 1)
    return _CADENCE_RUNS_PER_MONTH[cadence]


def suggest_gpu_tier(model_type: MlModelType, training_data_gb: float) -> GpuTrainingTier:
    """Pick a GPU tier from model type + data size. Bigger data nudges up."""
    base = _MODEL_TYPE_DEFAULT_TIER[model_type]
    # Data-volume nudges: > 500 GB → at least Medium; > 2000 GB → Large.
    order: list[GpuTrainingTier] = ["small", "medium", "large"]
    idx = order.index(base)
    if training_data_gb > 500 and idx < 1:
        idx = 1
    if training_data_gb > 2000 and idx < 2:
        idx = 2
    return order[idx]


def suggest_hours_per_run(tier: GpuTrainingTier, training_data_gb: float) -> float:
    """Crude estimate of training-hours per run from data size + tier throughput.

    Throughput is a proxy: how many GB the tier can churn through per hour.
    These are deliberate ball-parks — the customer should override if they
    know better.
    """
    throughput_gb_per_hr: dict[GpuTrainingTier, float] = {
        "small": 20.0,    # A10G: lightweight DL, embeddings
        "medium": 100.0,  # A100 × 8: fine-tuning workloads
        "large": 400.0,   # H100 × 8: large LLM fine-tuning
    }
    raw = training_data_gb / throughput_gb_per_hr[tier]
    return max(0.5, round(raw, 2))


# ----------------------------------------------------------------------
# Training
# ----------------------------------------------------------------------


class ModelTrainingIn(BaseModel):
    model_type: MlModelType = Field(default="deep_learning", description="What kind of ML model is being trained")
    num_models: int = Field(default=1, gt=0, description="How many distinct models are trained/retrained regularly")
    retrain_cadence: RetrainCadence = Field(default="monthly", description="How often each model is retrained")
    training_data_gb_per_model: float = Field(default=50, gt=0, description="Training data size per model (GB)")
    gpu_tier: Optional[GpuTrainingTier] = Field(default=None, description="GPU tier; if omitted, auto-picked from model type + data size")
    hours_per_run: Optional[float] = Field(default=None, gt=0, description="Hours per training run; if omitted, auto-estimated from data size + tier")
    training_period_months: int = Field(default=6, gt=0, le=120, description="How many months to project training costs")
    region: str = Field(default=DEFAULT_REGION)


class ModelTrainingOut(BaseModel):
    model_type: MlModelType
    num_models: int
    retrain_cadence: RetrainCadence
    runs_per_month: float
    training_data_gb_per_model: float

    # Tier resolved (auto-picked if user didn't set)
    gpu_tier: GpuTrainingTier
    gpu_tier_label: str
    gpu_model: str
    instance_family: str
    gpus_per_run: int

    hours_per_run: float
    hours_per_run_source: Literal["user", "auto"]

    # Pricing
    dbu_per_hour_per_gpu: float
    list_dbu_price: float
    barclays_discount: float
    cost_per_hour_per_gpu: float
    aws_hourly_per_gpu: float

    # Monthly costs (all models combined)
    dbu_monthly: float
    aws_monthly: float
    monthly_cost: float
    months: int
    total_cost: float


def calculate_model_training(inp: ModelTrainingIn) -> ModelTrainingOut:
    pricing = get_pricing()

    tier_key: GpuTrainingTier = inp.gpu_tier or suggest_gpu_tier(
        inp.model_type, inp.training_data_gb_per_model
    )
    tier = pricing.gpu_training_tiers[tier_key]

    if inp.hours_per_run is not None and inp.hours_per_run > 0:
        hours = float(inp.hours_per_run)
        hours_source: Literal["user", "auto"] = "user"
    else:
        hours = suggest_hours_per_run(tier_key, inp.training_data_gb_per_model)
        hours_source = "auto"

    rpm = runs_per_month(inp.retrain_cadence, inp.training_period_months)

    # GPUs per run = GPUs that come with the tier's instance (e.g. Medium =
    # 8× A100 on a p4d.24xlarge). One instance per run; if customers need
    # multi-node parallelism that's a separate conversation.
    gpus_per_run = tier.gpus_per_instance

    # Cost per run = per-GPU $/hr × gpus × hours
    dbu_per_hour = tier.dbu_per_hour_per_gpu * gpus_per_run
    aws_per_hour = tier.aws_hourly_per_gpu * gpus_per_run

    # GPU Jobs Compute (post-Barclays discount)
    dbu_cost_per_hour = (
        dbu_per_hour * tier.list_dbu_price * (1.0 - tier.barclays_discount)
    )

    monthly_gpu_hours_per_model = hours * rpm
    monthly_gpu_hours_total = monthly_gpu_hours_per_model * inp.num_models

    dbu_monthly = dbu_cost_per_hour * monthly_gpu_hours_total
    aws_monthly = aws_per_hour * monthly_gpu_hours_total
    monthly_cost = dbu_monthly + aws_monthly

    return ModelTrainingOut(
        model_type=inp.model_type,
        num_models=inp.num_models,
        retrain_cadence=inp.retrain_cadence,
        runs_per_month=rpm,
        training_data_gb_per_model=inp.training_data_gb_per_model,
        gpu_tier=tier_key,
        gpu_tier_label=tier.label,
        gpu_model=tier.gpu_model,
        instance_family=tier.instance_family,
        gpus_per_run=gpus_per_run,
        hours_per_run=hours,
        hours_per_run_source=hours_source,
        dbu_per_hour_per_gpu=tier.dbu_per_hour_per_gpu,
        list_dbu_price=tier.list_dbu_price,
        barclays_discount=tier.barclays_discount,
        cost_per_hour_per_gpu=tier.cost_per_hour_per_gpu,
        aws_hourly_per_gpu=tier.aws_hourly_per_gpu,
        dbu_monthly=dbu_monthly,
        aws_monthly=aws_monthly,
        monthly_cost=monthly_cost,
        months=inp.training_period_months,
        total_cost=monthly_cost * inp.training_period_months,
    )


# ----------------------------------------------------------------------
# Serving
# ----------------------------------------------------------------------


def pick_serving_tier(
    tiers: list[ServingTierRow],
    avg_concurrency: float,
    model_size_gb: float | None = None,
) -> ServingTierRow:
    """Pick the smallest tier that fits the workload.

    - For CPU: smallest tier whose max_concurrency >= avg_concurrency.
    - For GPU: smallest tier whose max_model_gb >= model_size AND
      max_concurrency >= avg_concurrency.
    Falls back to the largest tier when nothing fits.
    """
    for t in tiers:
        if t.max_concurrency < avg_concurrency:
            continue
        if model_size_gb is not None and t.max_model_gb > 0 and t.max_model_gb < model_size_gb:
            continue
        return t
    return tiers[-1]


ServingMode = Literal["realtime", "batch"]


class ModelServingIn(BaseModel):
    mode: ServingMode = Field(
        default="realtime",
        description="`realtime` = always-on endpoint billed per hour; `batch` = scheduled jobs that score N records per run",
    )
    compute: ServingCompute = Field(default="cpu", description="CPU or GPU model serving")
    # --- Real-time only ---
    queries_per_second: float = Field(default=10, gt=0, description="Real-time: avg QPS over uptime (steady state + peaks)")
    model_execution_latency_sec: float = Field(default=0.1, gt=0, description="Per-request latency in seconds")
    uptime_hours_per_day: float = Field(default=24, gt=0, le=24, description="Real-time: hours per day endpoint receives requests")
    scale_to_zero: bool = Field(default=False, description="Real-time + CPU only — pay only during uptime hours instead of 24/7")
    # --- Batch only ---
    records_per_run: float = Field(default=1_000_000, gt=0, description="Batch: records scored per run")
    latency_per_record_sec: float = Field(default=0.01, gt=0, description="Batch: per-record processing latency (sec)")
    runs_per_month: float = Field(default=30, gt=0, description="Batch: scheduled runs per month (e.g. 30 for daily, 4.33 for weekly)")
    # --- Both ---
    days_per_month: int = Field(default=30, gt=0, le=31)
    months: int = Field(default=24, gt=0, le=120, description="Production period in months")
    model_size_gb: Optional[float] = Field(default=None, ge=0, description="Required for GPU — picks GPU class")
    region: str = Field(default=DEFAULT_REGION)


class ModelServingOut(BaseModel):
    mode: ServingMode
    compute: ServingCompute
    tier: ServingTierLit
    tier_label: str

    # Real-time-flavoured (set to 0 / "" in batch mode)
    avg_concurrency: float
    min_concurrency: int
    max_concurrency: int
    utilization: float

    # Batch-flavoured (set to 0 in real-time mode)
    batch_runtime_hours_per_run: float
    batch_runtime_hours_per_month: float
    batch_runs_per_month: float

    dbu_per_hour: float          # effective DBU/hr being billed
    list_dbu_price: float
    barclays_discount: float
    cost_per_hour: float         # post-discount $/hr at current utilization
    billable_hours_per_day: float

    dbu_monthly: float
    monthly_cost: float
    months: int
    total_cost: float


def calculate_model_serving(inp: ModelServingIn) -> ModelServingOut:
    pricing = get_pricing()
    tiers = pricing.cpu_serving_tiers if inp.compute == "cpu" else pricing.gpu_serving_tiers
    if not tiers:
        raise RuntimeError(f"No serving tiers configured for compute={inp.compute}")

    model_size_for_picker = inp.model_size_gb if inp.compute == "gpu" else None

    if inp.mode == "batch":
        # Batch: throughput required during the run = records / (runtime budget).
        # We don't have a runtime budget — instead we treat the run as "saturate
        # the tier at full utilization." Pick a tier based on model size (GPU)
        # or just the smallest CPU tier; runtime is governed by latency per
        # record.
        chosen = pick_serving_tier(tiers, 1.0, model_size_gb=model_size_for_picker)
        # Per-run runtime in hours = records × per-record latency / 3600
        runtime_hr_per_run = inp.records_per_run * inp.latency_per_record_sec / 3600.0
        runtime_hr_per_month = runtime_hr_per_run * inp.runs_per_month

        # Batch jobs run at full utilization while active; no min/max scaling.
        dbu_per_hour = chosen.dbu_per_hour_at_max
        cost_per_hour = dbu_per_hour * chosen.list_dbu_price * (1.0 - chosen.barclays_discount)
        dbu_monthly = dbu_per_hour * runtime_hr_per_month
        monthly_cost = cost_per_hour * runtime_hr_per_month

        return ModelServingOut(
            mode="batch",
            compute=inp.compute,
            tier=chosen.tier,
            tier_label=chosen.label,
            avg_concurrency=0.0,
            min_concurrency=chosen.min_concurrency,
            max_concurrency=chosen.max_concurrency,
            utilization=1.0,
            batch_runtime_hours_per_run=runtime_hr_per_run,
            batch_runtime_hours_per_month=runtime_hr_per_month,
            batch_runs_per_month=inp.runs_per_month,
            dbu_per_hour=dbu_per_hour,
            list_dbu_price=chosen.list_dbu_price,
            barclays_discount=chosen.barclays_discount,
            cost_per_hour=cost_per_hour,
            billable_hours_per_day=runtime_hr_per_month / max(inp.days_per_month, 1),
            dbu_monthly=dbu_monthly,
            monthly_cost=monthly_cost,
            months=inp.months,
            total_cost=monthly_cost * inp.months,
        )

    # --- Real-time path (existing logic) ---
    avg_concurrency = inp.queries_per_second * inp.model_execution_latency_sec
    chosen = pick_serving_tier(tiers, avg_concurrency, model_size_gb=model_size_for_picker)

    util = max(0.0, min(1.0, avg_concurrency / chosen.max_concurrency))
    dbu_per_hour = chosen.dbu_per_hour_at_max * util
    # Floor at the tier's min provisioned size.
    min_util = chosen.min_concurrency / chosen.max_concurrency
    dbu_per_hour = max(dbu_per_hour, chosen.dbu_per_hour_at_max * min_util)
    cost_per_hour = dbu_per_hour * chosen.list_dbu_price * (1.0 - chosen.barclays_discount)

    if inp.compute == "cpu" and inp.scale_to_zero:
        billable_hours = inp.uptime_hours_per_day
    else:
        billable_hours = 24.0

    dbu_monthly = dbu_per_hour * billable_hours * inp.days_per_month
    monthly_cost = cost_per_hour * billable_hours * inp.days_per_month

    return ModelServingOut(
        mode="realtime",
        compute=inp.compute,
        tier=chosen.tier,
        tier_label=chosen.label,
        avg_concurrency=avg_concurrency,
        min_concurrency=chosen.min_concurrency,
        max_concurrency=chosen.max_concurrency,
        utilization=util,
        batch_runtime_hours_per_run=0.0,
        batch_runtime_hours_per_month=0.0,
        batch_runs_per_month=0.0,
        dbu_per_hour=dbu_per_hour,
        list_dbu_price=chosen.list_dbu_price,
        barclays_discount=chosen.barclays_discount,
        cost_per_hour=cost_per_hour,
        billable_hours_per_day=billable_hours,
        dbu_monthly=dbu_monthly,
        monthly_cost=monthly_cost,
        months=inp.months,
        total_cost=monthly_cost * inp.months,
    )
