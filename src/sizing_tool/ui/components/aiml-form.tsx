import { useState } from "react";
import {
  useEstimateModelTraining,
  useEstimateModelServing,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  type AimlTrainingInputs,
  type AimlTrainingResult,
  type AimlServingInputs,
  type AimlServingResult,
  type GpuTrainingTier,
  type MlModelType,
  type RetrainCadence,
  type ServingCompute,
  useUseCasesStore,
} from "@/lib/use-cases-store";

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

const num = (n: number, digits = 2) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(n);

const MODEL_TYPE_LABELS: Record<MlModelType, string> = {
  classical: "Classical ML (XGBoost, sklearn, LightGBM)",
  deep_learning: "Deep Learning (CNN, RNN, BERT-base)",
  llm_finetune: "LLM Fine-tuning (Llama, Mistral, MPT)",
  embeddings: "Embedding models",
};

const CADENCE_LABELS: Record<RetrainCadence, string> = {
  continuous: "Continuous (≈ daily)",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  once: "Once (no retraining)",
};

const GPU_TIER_LABELS: Record<GpuTrainingTier, string> = {
  small: "Small (A10G, g5.2xlarge)",
  medium: "Medium (A100 ×8, p4d.24xlarge)",
  large: "Large (H100 ×8, p5.48xlarge)",
};

// =====================================================================
// Training form
// =====================================================================

export function AimlTrainingForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: AimlTrainingInputs;
  result: AimlTrainingResult | undefined;
  region: string;
  onInputsChange: (inputs: AimlTrainingInputs) => void;
  onResult: (result: AimlTrainingResult | undefined) => void;
}) {
  const [numModels, setNumModels] = useState(String(inputs.num_models));
  const [dataGb, setDataGb] = useState(String(inputs.training_data_gb_per_model));
  const [hoursPerRun, setHoursPerRun] = useState(
    inputs.hours_per_run == null ? "" : String(inputs.hours_per_run),
  );
  const [months, setMonths] = useState(String(inputs.training_period_months));

  const estimate = useEstimateModelTraining({
    mutation: { onSuccess: (data) => onResult(data.data) },
  });

  const setModelType = (t: MlModelType) =>
    onInputsChange({ ...inputs, model_type: t });
  const setCadence = (c: RetrainCadence) =>
    onInputsChange({ ...inputs, retrain_cadence: c });
  const setTier = (val: string) =>
    onInputsChange({
      ...inputs,
      gpu_tier: val === "auto" ? null : (val as GpuTrainingTier),
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: AimlTrainingInputs = {
      model_type: inputs.model_type,
      num_models: parseInt(numModels, 10) || 1,
      retrain_cadence: inputs.retrain_cadence,
      training_data_gb_per_model: parseFloat(dataGb),
      gpu_tier: inputs.gpu_tier,
      hours_per_run: hoursPerRun ? parseFloat(hoursPerRun) : null,
      training_period_months: parseInt(months, 10) || 6,
    };
    onInputsChange(next);
    estimate.mutate({ ...next, region });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field n={1} question="What types of ML models will you train?" example="Deep Learning">
          <Select value={inputs.model_type} onValueChange={(v) => setModelType(v as MlModelType)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(MODEL_TYPE_LABELS) as MlModelType[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {MODEL_TYPE_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field n={2} question="How many models will you train/retrain regularly?" example="3 models">
          <NumInput value={numModels} setValue={setNumModels} placeholder="e.g. 3" min="1" step="1" />
        </Field>

        <Field n={3} question="How often is each model retrained?" example="Weekly">
          <Select value={inputs.retrain_cadence} onValueChange={(v) => setCadence(v as RetrainCadence)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(CADENCE_LABELS) as RetrainCadence[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {CADENCE_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          n={4}
          question="Approximate training data size per model, in GB?"
          example="50 GB"
        >
          <NumInput value={dataGb} setValue={setDataGb} placeholder="e.g. 50" min="0.1" step="0.1" />
        </Field>

        <Field
          n={5}
          question="GPU tier (leave on Auto to pick from model type + data size)"
          example="Auto"
        >
          <Select value={inputs.gpu_tier ?? "auto"} onValueChange={setTier}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto (recommended)</SelectItem>
              {(Object.keys(GPU_TIER_LABELS) as GpuTrainingTier[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {GPU_TIER_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          n={6}
          question="Hours per training run (leave blank to auto-estimate)"
          example="2 hours (auto-estimated)"
        >
          <NumInput
            value={hoursPerRun}
            setValue={setHoursPerRun}
            placeholder="leave blank for auto"
            min="0"
            step="0.1"
          />
        </Field>

        <Field n={7} question="Training period in months" example="6 months">
          <NumInput value={months} setValue={setMonths} placeholder="e.g. 6" min="1" max="120" step="1" />
        </Field>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={estimate.isPending}>
            {estimate.isPending ? "Calculating..." : result ? "Recalculate" : "Calculate"}
          </Button>
          {estimate.isError && (
            <p className="text-sm text-destructive">Failed to calculate. Check your answers.</p>
          )}
        </div>
      </form>

      {result && (
        <div className="rounded-lg border border-primary/20 bg-card p-5 space-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Training monthly cost</p>
            <p className="text-2xl font-bold">{usd(result.monthly_cost)}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Over {result.months} {result.months === 1 ? "month" : "months"} of training
            </p>
            <p className="text-3xl font-bold">{usd(result.total_cost)}</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Databricks DBU monthly</dt>
              <dd className="font-mono text-lg">{usd(result.dbu_monthly)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">AWS EC2 monthly (list)</dt>
              <dd className="font-mono text-lg">{usd(result.aws_monthly)}</dd>
            </div>
          </dl>

          <Separator />

          <details className="group space-y-3">
            <summary className="font-semibold text-sm cursor-pointer list-none flex items-center gap-2">
              <span>How the calculation works</span>
              <span className="text-xs text-muted-foreground group-open:hidden">(show steps)</span>
              <span className="text-xs text-muted-foreground hidden group-open:inline">(hide)</span>
            </summary>
            <ol className="space-y-2 text-xs mt-3">
              <Step
                n={1}
                title="GPU tier"
                formula="From model type + data size (auto), or user override"
                math={`${result.gpu_tier_label} — ${result.gpu_model} on ${result.instance_family}`}
              />
              <Step
                n={2}
                title="Hours per training run"
                formula={
                  result.hours_per_run_source === "auto"
                    ? "Auto-estimated from data size / tier throughput"
                    : "User-supplied"
                }
                math={`${num(result.hours_per_run, 2)} hrs/run`}
              />
              <Step
                n={3}
                title="Runs per month per model"
                formula="From retraining cadence"
                math={`${CADENCE_LABELS[result.retrain_cadence]} → ${num(result.runs_per_month, 2)} runs/mo`}
              />
              <Step
                n={4}
                title="GPU-hours per month (all models)"
                formula="hours/run × runs/mo × #models × GPUs/run"
                math={`${num(result.hours_per_run, 2)} × ${num(result.runs_per_month, 2)} × ${result.num_models} × ${result.gpus_per_run} = ${num(result.hours_per_run * result.runs_per_month * result.num_models * result.gpus_per_run, 2)} GPU-hr`}
              />
              <Step
                n={5}
                title="Monthly DBU cost (post-Barclays discount)"
                formula="DBU/hr/GPU × $DBU × (1 − discount) × GPU-hrs"
                math={`${num(result.dbu_per_hour_per_gpu, 2)} × $${result.list_dbu_price} × (1 − ${result.barclays_discount}) × ${num(result.hours_per_run * result.runs_per_month * result.num_models * result.gpus_per_run, 2)} = ${usd(result.dbu_monthly)}`}
              />
              <Step
                n={6}
                title="Monthly AWS EC2 cost"
                formula="AWS $/hr/GPU × GPU-hrs"
                math={`$${num(result.aws_hourly_per_gpu, 4)} × ${num(result.hours_per_run * result.runs_per_month * result.num_models * result.gpus_per_run, 2)} = ${usd(result.aws_monthly)}`}
              />
              <Step
                n={7}
                title="Total over period"
                formula="monthly × months"
                math={`${usd(result.monthly_cost)} × ${result.months} = ${usd(result.total_cost)}`}
              />
            </ol>
          </details>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Serving form
// =====================================================================

export function AimlServingForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: AimlServingInputs;
  result: AimlServingResult | undefined;
  region: string;
  onInputsChange: (inputs: AimlServingInputs) => void;
  onResult: (result: AimlServingResult | undefined) => void;
}) {
  const [qps, setQps] = useState(String(inputs.queries_per_second));
  const [latency, setLatency] = useState(String(inputs.model_execution_latency_sec));
  const [uptime, setUptime] = useState(String(inputs.uptime_hours_per_day));
  const [days, setDays] = useState(String(inputs.days_per_month));
  const [months, setMonths] = useState(String(inputs.months));
  const [modelSize, setModelSize] = useState(
    inputs.model_size_gb == null ? "" : String(inputs.model_size_gb),
  );
  const [recordsPerRun, setRecordsPerRun] = useState(String(inputs.records_per_run));
  const [latencyPerRecord, setLatencyPerRecord] = useState(String(inputs.latency_per_record_sec));
  const [runsPerMonth, setRunsPerMonth] = useState(String(inputs.runs_per_month));

  const estimate = useEstimateModelServing({
    mutation: { onSuccess: (data) => onResult(data.data) },
  });

  const setMode = (m: "realtime" | "batch") =>
    onInputsChange({ ...inputs, mode: m });
  const setCompute = (c: ServingCompute) =>
    onInputsChange({ ...inputs, compute: c });
  const setScaleToZero = (v: boolean) =>
    onInputsChange({ ...inputs, scale_to_zero: v });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: AimlServingInputs = {
      mode: inputs.mode,
      compute: inputs.compute,
      queries_per_second: parseFloat(qps) || 0.01,
      model_execution_latency_sec: parseFloat(latency) || 0.01,
      uptime_hours_per_day: parseFloat(uptime) || 24,
      scale_to_zero: inputs.scale_to_zero,
      records_per_run: parseFloat(recordsPerRun) || 1,
      latency_per_record_sec: parseFloat(latencyPerRecord) || 0.001,
      runs_per_month: parseFloat(runsPerMonth) || 1,
      days_per_month: parseInt(days, 10) || 30,
      months: parseInt(months, 10) || 24,
      model_size_gb: modelSize ? parseFloat(modelSize) : null,
    };
    onInputsChange(next);
    estimate.mutate({ ...next, region });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field n={1} question="Real-time endpoint or batch inference?" example="Real-time">
          <Select value={inputs.mode} onValueChange={(v) => setMode(v as "realtime" | "batch")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="realtime">Real-time — always-on endpoint, billed per hour</SelectItem>
              <SelectItem value="batch">Batch — scheduled jobs that score N records per run</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <Field n={2} question="CPU or GPU compute?" example="CPU">
          <Select value={inputs.compute} onValueChange={(v) => setCompute(v as ServingCompute)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cpu">CPU — classical ML, lightweight models</SelectItem>
              <SelectItem value="gpu">GPU — deep learning, LLMs, embeddings</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        {inputs.compute === "gpu" && (
          <Field n={3} question="Model size in GB (picks the GPU class)" example="20 GB">
            <NumInput
              value={modelSize}
              setValue={setModelSize}
              placeholder="e.g. 20"
              min="0.1"
              step="0.1"
            />
          </Field>
        )}

        {inputs.mode === "realtime" ? (
          <>
            <Field n={4} question="Queries per second (avg, including peaks)" example="50 QPS">
              <NumInput value={qps} setValue={setQps} placeholder="e.g. 50" min="0.01" step="any" />
            </Field>

            <Field n={5} question="Model execution latency per request (seconds)" example="0.1 sec">
              <NumInput value={latency} setValue={setLatency} placeholder="e.g. 0.1" min="0.001" step="any" />
            </Field>

            <Field n={6} question="Uptime hours per day" example="24 hours">
              <NumInput value={uptime} setValue={setUptime} placeholder="e.g. 24" min="0.5" max="24" step="0.5" />
            </Field>

            {inputs.compute === "cpu" && (
              <Field
                n={7}
                question="Scale-to-zero when idle?"
                example="Yes (pay only during uptime hours)"
              >
                <Select
                  value={inputs.scale_to_zero ? "yes" : "no"}
                  onValueChange={(v) => setScaleToZero(v === "yes")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no">No — endpoint stays up 24/7</SelectItem>
                    <SelectItem value="yes">Yes — bill only during uptime hours</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
          </>
        ) : (
          <>
            <Field n={4} question="Records scored per batch run" example="10,000,000 records">
              <NumInput value={recordsPerRun} setValue={setRecordsPerRun} placeholder="e.g. 10000000" min="1" step="1" />
            </Field>

            <Field n={5} question="Latency per record (seconds)" example="0.01 sec">
              <NumInput value={latencyPerRecord} setValue={setLatencyPerRecord} placeholder="e.g. 0.01" min="0.0001" step="any" />
            </Field>

            <Field n={6} question="Runs per month (30 = daily, 4.33 = weekly, 1 = monthly)" example="30">
              <NumInput value={runsPerMonth} setValue={setRunsPerMonth} placeholder="e.g. 30" min="0.01" step="1" />
            </Field>
          </>
        )}

        <Field n={inputs.mode === "realtime" ? (inputs.compute === "cpu" ? 8 : 7) : 7} question="Days per month" example="30">
          <NumInput value={days} setValue={setDays} placeholder="e.g. 30" min="1" max="31" step="1" />
        </Field>

        <Field n={inputs.mode === "realtime" ? (inputs.compute === "cpu" ? 9 : 8) : 8} question="Production period in months" example="24 months">
          <NumInput value={months} setValue={setMonths} placeholder="e.g. 24" min="1" max="120" step="1" />
        </Field>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={estimate.isPending}>
            {estimate.isPending ? "Calculating..." : result ? "Recalculate" : "Calculate"}
          </Button>
          {estimate.isError && (
            <p className="text-sm text-destructive">Failed to calculate. Check your answers.</p>
          )}
        </div>
      </form>

      {result && (
        <div className="rounded-lg border border-primary/20 bg-card p-5 space-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Serving monthly cost</p>
            <p className="text-2xl font-bold">{usd(result.monthly_cost)}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Over {result.months} {result.months === 1 ? "month" : "months"} of production
            </p>
            <p className="text-3xl font-bold">{usd(result.total_cost)}</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                {result.mode === "batch" ? "Compute tier" : "Endpoint tier"}
              </dt>
              <dd className="font-mono text-lg">{result.tier_label}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {result.mode === "batch" ? "Runtime hrs / month" : "Avg concurrency"}
              </dt>
              <dd className="font-mono text-lg">
                {result.mode === "batch"
                  ? num(result.batch_runtime_hours_per_month, 2)
                  : num(result.avg_concurrency, 2)}
              </dd>
            </div>
          </dl>

          <Separator />

          <details className="group space-y-3">
            <summary className="font-semibold text-sm cursor-pointer list-none flex items-center gap-2">
              <span>How the calculation works</span>
              <span className="text-xs text-muted-foreground group-open:hidden">(show steps)</span>
              <span className="text-xs text-muted-foreground hidden group-open:inline">(hide)</span>
            </summary>
            {result.mode === "realtime" ? (
              <ol className="space-y-2 text-xs mt-3">
                <Step n={1} title="Average concurrency" formula="QPS × latency"
                  math={`${qps} × ${latency} = ${num(result.avg_concurrency, 2)}`} />
                <Step n={2} title="Endpoint tier" formula="Smallest tier whose max-concurrency fits"
                  math={`${result.tier_label} (min ${result.min_concurrency} · max ${result.max_concurrency})`} />
                <Step n={3} title="DBUs per hour" formula="tier max-DBUs × utilization (floored at min)"
                  math={`utilization ${(result.utilization * 100).toFixed(1)}% → ${num(result.dbu_per_hour, 2)} DBU/hr`} />
                <Step n={4} title="Billable hours per day"
                  formula={result.compute === "cpu" ? "uptime hrs if scale-to-zero, else 24" : "GPU endpoints don't scale to zero (24h/day)"}
                  math={`${result.billable_hours_per_day} hrs/day`} />
                <Step n={5} title="Monthly cost" formula="$/hr × hrs/day × days/mo (post-discount)"
                  math={`${usd(result.cost_per_hour)} × ${result.billable_hours_per_day} × ${days} = ${usd(result.monthly_cost)}`} />
                <Step n={6} title="Total over period" formula="monthly × months"
                  math={`${usd(result.monthly_cost)} × ${result.months} = ${usd(result.total_cost)}`} />
              </ol>
            ) : (
              <ol className="space-y-2 text-xs mt-3">
                <Step n={1} title="Runtime per run"
                  formula="records × latency_per_record / 3600"
                  math={`${recordsPerRun} × ${latencyPerRecord} / 3600 = ${num(result.batch_runtime_hours_per_run, 2)} hrs`} />
                <Step n={2} title="Runtime hours per month"
                  formula="runtime/run × runs/month"
                  math={`${num(result.batch_runtime_hours_per_run, 2)} × ${runsPerMonth} = ${num(result.batch_runtime_hours_per_month, 2)} hrs`} />
                <Step n={3} title="Compute tier" formula="Smallest tier that fits model size (GPU) or default (CPU)"
                  math={`${result.tier_label}`} />
                <Step n={4} title="DBUs per hour (full utilization)"
                  formula="Batch jobs saturate the tier"
                  math={`${num(result.dbu_per_hour, 2)} DBU/hr`} />
                <Step n={5} title="Monthly cost"
                  formula="$/hr × runtime hrs/month (post-discount)"
                  math={`${usd(result.cost_per_hour)} × ${num(result.batch_runtime_hours_per_month, 2)} = ${usd(result.monthly_cost)}`} />
                <Step n={6} title="Total over period" formula="monthly × months"
                  math={`${usd(result.monthly_cost)} × ${result.months} = ${usd(result.total_cost)}`} />
              </ol>
            )}
          </details>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Helpers (shared)
// =====================================================================

function NumInput({
  value,
  setValue,
  placeholder,
  min,
  max,
  step,
}: {
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  step?: string;
}) {
  return (
    <Input
      type="number"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className="italic placeholder:italic"
      placeholder={placeholder}
      min={min}
      max={max}
      step={step}
    />
  );
}

function Field({
  n,
  question,
  example,
  children,
}: {
  n: number;
  question: string;
  example: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label className="flex items-start gap-2 text-base font-medium leading-snug">
        <span className="text-muted-foreground tabular-nums">{n}.</span>
        <span>{question}</span>
      </Label>
      <div className="pl-6 space-y-1.5">
        {children}
        <p className="text-xs text-muted-foreground italic">Example: {example}</p>
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  formula,
  math,
}: {
  n: number;
  title: string;
  formula: string;
  math: string;
}) {
  return (
    <li className="flex gap-3">
      <Badge variant="outline" className="h-5 shrink-0">
        {n}
      </Badge>
      <div className="flex-1 space-y-0.5">
        <p className="font-medium">{title}</p>
        <p className="font-mono text-muted-foreground">{formula}</p>
        <p className="font-mono">{math}</p>
      </div>
    </li>
  );
}
