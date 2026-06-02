import { useState } from "react";
import { useEstimateSql } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type SqlInputs,
  type SqlResult,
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

export function SqlForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: SqlInputs;
  result: SqlResult | undefined;
  region: string;
  onInputsChange: (inputs: SqlInputs) => void;
  onResult: (result: SqlResult | undefined) => void;
}) {
  const [users, setUsers] = useState(String(inputs.users));
  const [dataGb, setDataGb] = useState(String(inputs.data_per_query_gb));
  const [uptime, setUptime] = useState(String(inputs.uptime_hours_per_day));
  const [days, setDays] = useState(String(inputs.days_per_month));
  const [months, setMonths] = useState(String(inputs.months));
  const [growthPct, setGrowthPct] = useState(String(inputs.annual_data_growth_pct ?? 0));

  const estimate = useEstimateSql({
    mutation: { onSuccess: (data) => onResult(data.data) },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: SqlInputs = {
      users: parseInt(users, 10),
      data_per_query_gb: parseFloat(dataGb),
      uptime_hours_per_day: parseFloat(uptime),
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
        <Field n={1} question="How many users will use this warehouse?" example="60 users">
          <NumInput value={users} setValue={setUsers} placeholder="e.g. 60" min="1" step="1" />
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
          question="How many hours per day will users be actively running queries?"
          example="8 hours of active query time"
        >
          <NumInput value={uptime} setValue={setUptime} placeholder="e.g. 8" min="0.5" max="24" step="0.5" />
        </Field>

        <Field n={4} question="How many active days per month?" example="20 days">
          <NumInput value={days} setValue={setDays} placeholder="e.g. 20" min="1" max="31" step="1" />
        </Field>

        <Field n={5} question="For how many months should we cost production?" example="24 months">
          <NumInput value={months} setValue={setMonths} placeholder="e.g. 24" min="1" max="120" step="1" />
        </Field>

        <Field
          n={6}
          question="How much will your data per query grow per year (%)? (Warehouse may step up to a larger size if data crosses a threshold)"
          example="50 (data is 1.5× larger after 12 months — may bump warehouse from small → medium)"
        >
          <NumInput value={growthPct} setValue={setGrowthPct} placeholder="e.g. 50 (use 0 for flat)" min="0" max="500" step="1" />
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
            <p className="text-xs text-muted-foreground">SQL monthly cost</p>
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
              <dt className="text-xs text-muted-foreground">AWS EC2 monthly (list)</dt>
              <dd className="font-mono text-lg">{usd(result.aws_monthly)}</dd>
            </div>
          </dl>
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

