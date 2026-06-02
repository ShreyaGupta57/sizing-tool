import { useState } from "react";
import { useEstimateBiDaily } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  type BiDailyInputs,
  type BiDailyResult,
  useUseCasesStore,
} from "@/lib/use-cases-store";

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

const usdHr = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(n);

const num = (n: number, digits = 2) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(n);

export function BiDailyForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: BiDailyInputs;
  result: BiDailyResult | undefined;
  region: string;
  onInputsChange: (inputs: BiDailyInputs) => void;
  onResult: (result: BiDailyResult | undefined) => void;
}) {
  const [reports, setReports] = useState(String(inputs.daily_reports));
  const [refreshMin, setRefreshMin] = useState(String(inputs.refresh_minutes_per_report));
  const [dataGb, setDataGb] = useState(String(inputs.data_per_refresh_gb));
  const [days, setDays] = useState(String(inputs.days_per_month));
  const [months, setMonths] = useState(String(inputs.months));
  const [growthPct, setGrowthPct] = useState(String(inputs.annual_data_growth_pct ?? 0));

  const estimate = useEstimateBiDaily({
    mutation: { onSuccess: (data) => onResult(data.data) },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: BiDailyInputs = {
      daily_reports: parseInt(reports, 10),
      refresh_minutes_per_report: parseFloat(refreshMin),
      data_per_refresh_gb: parseFloat(dataGb),
      days_per_month: parseInt(days, 10),
      months: parseInt(months, 10) || 24,
      annual_data_growth_pct: parseFloat(growthPct) || 0,
    };
    onInputsChange(next);
    estimate.mutate({ ...next, region });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field n={1} question="How many dashboards refresh daily?" example="20 dashboards">
          <NumInput value={reports} setValue={setReports} placeholder="e.g. 20" min="1" step="1" />
        </Field>

        <Field
          n={2}
          question="How long does each dashboard take to refresh, in minutes?"
          example="5 minutes"
        >
          <NumInput
            value={refreshMin}
            setValue={setRefreshMin}
            placeholder="e.g. 5"
            min="0.1"
            step="0.1"
          />
        </Field>

        <Field
          n={3}
          question="How much data does each refreshed dashboard query, on average (GB)?"
          example="5 GB"
        >
          <NumInput value={dataGb} setValue={setDataGb} placeholder="e.g. 5" min="0.1" step="0.1" />
        </Field>

        <Field n={4} question="How many days a month do the dashboards refresh?" example="30 days">
          <NumInput value={days} setValue={setDays} placeholder="e.g. 30" min="1" max="31" step="1" />
        </Field>

        <Field n={5} question="For how many months should we cost production?" example="24 months">
          <NumInput value={months} setValue={setMonths} placeholder="e.g. 24" min="1" max="120" step="1" />
        </Field>

        <Field
          n={6}
          question="How much will data per refresh grow per year (%)?"
          example="10 (refresh time scales linearly; cost compounds monthly)"
        >
          <NumInput value={growthPct} setValue={setGrowthPct} placeholder="e.g. 10 (use 0 for flat)" min="0" max="500" step="1" />
        </Field>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={estimate.isPending}>
            {estimate.isPending ? "Calculating..." : result ? "Recalculate" : "Calculate"}
          </Button>
          {estimate.isError && (
            <p className="text-sm text-destructive">
              Failed to calculate. Check your answers.
            </p>
          )}
        </div>
      </form>

      {result && (
        <div className="rounded-lg border border-primary/20 bg-card p-5 space-y-4">
          <div>
            <p className="text-xs text-muted-foreground">Daily refresh monthly cost</p>
            <p className="text-2xl font-bold">{usd(result.monthly_cost)}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Over {result.months} {result.months === 1 ? "month" : "months"} of production
            </p>
            <p className="text-3xl font-bold">{usd(result.total_cost)}</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Databricks DBU monthly</dt>
              <dd className="font-mono text-lg">{usd(result.dbu_monthly)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">AWS EC2 monthly</dt>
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
                title="Pick warehouse size from data per refresh"
                formula="Lower bound of the data → size table"
                math={`${dataGb} GB → ${result.warehouse_size_label} (driver: ${result.driver_instance}, ${result.workers_per_cluster} workers)`}
              />
              <Step
                n={2}
                title="Max parallel clusters (informational)"
                formula="max(1, floor(reports × 10% / 10))"
                math={`max(1, floor(${reports} × 0.10 / 10)) = ${result.num_clusters}`}
              />
              <Step
                n={3}
                title="Total refresh hours per day"
                formula="(refresh minutes / 60) × reports"
                math={`(${refreshMin} / 60) × ${reports} = ${num(result.total_refresh_hours_per_day)} hrs/day`}
              />
              <Step
                n={4}
                title="Databricks monthly cost"
                formula="cost/hr × refresh hrs/day × days/month"
                math={`${usd(result.cost_per_hour_per_cluster)} × ${num(result.total_refresh_hours_per_day)} × ${days} = ${usd(result.dbu_monthly)}`}
              />
              <Step
                n={5}
                title={`AWS driver monthly (${result.driver_instance})`}
                formula="driver $/hr × refresh hrs/day × 1 driver × days/month"
                math={`${usdHr(result.aws_driver_hourly_usd)} × ${num(result.total_refresh_hours_per_day)} × 1 × ${days} = ${usd(result.aws_driver_hourly_usd * result.total_refresh_hours_per_day * 1 * parseInt(days, 10))}`}
              />
              <Step
                n={6}
                title="AWS workers monthly (i3.2xlarge)"
                formula="worker $/hr × refresh hrs/day × workers × days/month"
                math={`${usdHr(result.aws_workers_hourly_usd / result.workers_per_cluster)} × ${num(result.total_refresh_hours_per_day)} × ${result.workers_per_cluster} × ${days} = ${usd((result.aws_workers_hourly_usd / result.workers_per_cluster) * result.total_refresh_hours_per_day * result.workers_per_cluster * parseInt(days, 10))}`}
              />
              <Step
                n={7}
                title="AWS monthly total"
                formula="driver + workers"
                math={`${usd(result.aws_driver_hourly_usd * result.total_refresh_hours_per_day * 1 * parseInt(days, 10))} + ${usd((result.aws_workers_hourly_usd / result.workers_per_cluster) * result.total_refresh_hours_per_day * result.workers_per_cluster * parseInt(days, 10))} = ${usd(result.aws_monthly)}`}
              />
              <Step
                n={8}
                title="Total monthly"
                formula="DBU + AWS"
                math={`${usd(result.dbu_monthly)} + ${usd(result.aws_monthly)} = ${usd(result.monthly_cost)}`}
              />
              <Step
                n={9}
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
      required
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
