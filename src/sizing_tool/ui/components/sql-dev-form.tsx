import { useState } from "react";
import { useEstimateSqlDev } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  type SqlDevInputs,
  type SqlDevResult,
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

export function SqlDevForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: SqlDevInputs;
  result: SqlDevResult | undefined;
  region: string;
  onInputsChange: (inputs: SqlDevInputs) => void;
  onResult: (result: SqlDevResult | undefined) => void;
}) {
  const [devs, setDevs] = useState(String(inputs.developers));
  const [dataGb, setDataGb] = useState(String(inputs.data_per_query_gb));
  const [hours, setHours] = useState(String(inputs.hours_per_day));
  const [days, setDays] = useState(String(inputs.days_per_month));
  const [months, setMonths] = useState(String(inputs.months));

  const estimate = useEstimateSqlDev({
    mutation: { onSuccess: (data) => onResult(data.data) },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: SqlDevInputs = {
      developers: parseInt(devs, 10),
      data_per_query_gb: parseFloat(dataGb),
      hours_per_day: parseFloat(hours),
      days_per_month: parseInt(days, 10),
      months: parseInt(months, 10) || 6,
    };
    onInputsChange(next);
    estimate.mutate({ ...next, region });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field n={1} question="How many developers will use this warehouse?" example="3 developers">
          <NumInput value={devs} setValue={setDevs} placeholder="e.g. 3" min="1" step="1" />
        </Field>

        <Field
          n={2}
          question="How much data does each query scan on average, in GB?"
          example="5 GB"
        >
          <NumInput value={dataGb} setValue={setDataGb} placeholder="e.g. 5" min="0.1" step="0.1" />
        </Field>

        <Field
          n={3}
          question="How many hours per day will the warehouse be running?"
          example="6 hours"
        >
          <NumInput value={hours} setValue={setHours} placeholder="e.g. 6" min="0.5" max="24" step="0.5" />
        </Field>

        <Field n={4} question="How many active days per month?" example="20 days">
          <NumInput value={days} setValue={setDays} placeholder="e.g. 20" min="1" max="31" step="1" />
        </Field>

        <Field n={5} question="How many months will the dev phase last?" example="6 months">
          <NumInput value={months} setValue={setMonths} placeholder="e.g. 6" min="1" max="120" step="1" />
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
            <p className="text-xs text-muted-foreground">SQL dev monthly cost</p>
            <p className="text-2xl font-bold">{usd(result.monthly_cost)}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Over {result.months} {result.months === 1 ? "month" : "months"} of development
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
                title="Pick warehouse size from data per query"
                formula="Lower bound of the data → size table"
                math={`${dataGb} GB → ${result.warehouse_size_label} (driver: ${result.driver_instance}, ${result.workers_per_cluster} workers)`}
              />
              <Step
                n={2}
                title="Number of clusters"
                formula="max(1, floor(developers / 10))"
                math={`max(1, floor(${devs} / 10)) = ${result.num_clusters}`}
              />
              <Step
                n={3}
                title="Databricks monthly cost"
                formula="cost/hr × clusters × hours/day × days/month"
                math={`${usd(result.cost_per_hour_per_cluster)} × ${result.num_clusters} × ${hours} × ${days} = ${usd(result.dbu_monthly)}`}
              />
              <Step
                n={4}
                title="AWS per cluster $/hr"
                formula={`(1 driver × ${result.driver_instance}) + (${result.workers_per_cluster} workers × i3.2xlarge)`}
                math={`(1 × ${usdHr(result.aws_driver_hourly_usd)}) + (${result.workers_per_cluster} × ${usdHr(result.aws_workers_hourly_usd / result.workers_per_cluster)}) = ${usdHr(result.aws_driver_hourly_usd)} + ${usdHr(result.aws_workers_hourly_usd)} = ${usdHr(result.aws_driver_hourly_usd + result.aws_workers_hourly_usd)}/hr per cluster`}
              />
              <Step
                n={5}
                title="AWS monthly"
                formula="per-cluster $/hr × clusters × hours/day × days/month"
                math={`${usdHr(result.aws_driver_hourly_usd + result.aws_workers_hourly_usd)} × ${result.num_clusters} × ${hours} × ${days} = ${usd(result.aws_monthly)}`}
              />
              <Step
                n={6}
                title="Total monthly"
                formula="DBU + AWS"
                math={`${usd(result.dbu_monthly)} + ${usd(result.aws_monthly)} = ${usd(result.monthly_cost)}`}
              />
              <Step
                n={7}
                title="Total over dev period"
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
