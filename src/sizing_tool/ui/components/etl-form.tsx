import { useState } from "react";
import { useEstimateEtl } from "@/lib/api";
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
import {
  type Complexity,
  type EtlInputs,
  type EtlResult,
  useUseCasesStore,
} from "@/lib/use-cases-store";
import { awsMonthlyCost } from "@/lib/regions";

const COMPLEXITY_DESCRIPTIONS: Record<Complexity, string> = {
  simple:
    "Read a file → cast types, add a derived column → write to 1 table. No joins, no shuffles.",
  medium:
    "Read more than 1 related tables (e.g. orders, customers, products) → filter invalid rows → shuffle join on customer_id → broadcast join on product_id → GROUP BY aggregations → write to multiple tables.",
  complex:
    "Read 5 tables (2 with nested arrays) → explode arrays (5.5x row expansion) → 4-way shuffle join → window functions (running totals, rankings) → lag/lead sessionization → pivot promotion types → deduplicate with row_number() → write to 5 Delta tables.",
};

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

export function EtlForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: EtlInputs;
  result: EtlResult | undefined;
  region: string;
  onInputsChange: (inputs: EtlInputs) => void;
  onResult: (result: EtlResult | undefined) => void;
}) {
  const [inputGb, setInputGb] = useState<string>(String(inputs.input_gb));
  const [jobsPerDay, setJobsPerDay] = useState<string>(String(inputs.jobs_per_day));
  const [runtimeSla, setRuntimeSla] = useState<string>(
    inputs.runtime_sla_minutes == null ? "" : String(inputs.runtime_sla_minutes),
  );
  const [productionDays, setProductionDays] = useState<string>(
    String(inputs.production_days_per_month),
  );
  const [months, setMonths] = useState<string>(String(inputs.months ?? 24));
  const [growthPct, setGrowthPct] = useState<string>(
    String(inputs.annual_data_growth_pct ?? 0),
  );

  const estimate = useEstimateEtl({
    mutation: {
      onSuccess: (data) => {
        onResult(data.data);
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: EtlInputs = {
      complexity: inputs.complexity,
      input_gb: parseFloat(inputGb),
      jobs_per_day: parseInt(jobsPerDay, 10),
      production_days_per_month: parseInt(productionDays, 10),
      runtime_sla_minutes: runtimeSla ? parseFloat(runtimeSla) : null,
      months: parseInt(months, 10) || 24,
      annual_data_growth_pct: parseFloat(growthPct) || 0,
    };
    onInputsChange(next);
    estimate.mutate(next);
  };

  const setComplexity = (c: Complexity) =>
    onInputsChange({ ...inputs, complexity: c });

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-6">
        <Question n={1} question="How much data does each run process, in GB?" example="32 GB">
          <NumInput value={inputGb} onChange={setInputGb} placeholder="e.g. 32" min="0.1" step="0.1" required />
        </Question>

        <Question n={2} question="How complex is the ETL logic?" example="Complex">
          <Select value={inputs.complexity} onValueChange={(v) => setComplexity(v as Complexity)}>
            <SelectTrigger className="italic">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="simple">Simple</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="complex">Complex</SelectItem>
            </SelectContent>
          </Select>
          <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-2">
            <p className="font-medium">Not sure? Pick the closest match:</p>
            <ComplexityRow label="Simple" active={inputs.complexity === "simple"} description={COMPLEXITY_DESCRIPTIONS.simple} />
            <ComplexityRow label="Medium" active={inputs.complexity === "medium"} description={COMPLEXITY_DESCRIPTIONS.medium} />
            <ComplexityRow label="Complex" active={inputs.complexity === "complex"} description={COMPLEXITY_DESCRIPTIONS.complex} />
          </div>
        </Question>

        <Question n={3} question="How many times does this job run per day?" example="1">
          <NumInput value={jobsPerDay} onChange={setJobsPerDay} placeholder="e.g. 1" min="1" step="1" required />
        </Question>

        <Question n={4} question="How many days a month is the job in production?" example="30">
          <NumInput value={productionDays} onChange={setProductionDays} placeholder="e.g. 30" min="1" max="31" step="1" required />
        </Question>

        <Question
          n={5}
          question="How long do you expect each run to take, in minutes? (optional)"
          example="15 minutes"
        >
          <NumInput
            value={runtimeSla}
            onChange={setRuntimeSla}
            placeholder="e.g. 15 (leave blank to use defaults)"
            min="0"
            step="1"
          />
        </Question>

        <Question
          n={6}
          question="For how many months should we cost production?"
          example="24 months"
        >
          <NumInput
            value={months}
            onChange={setMonths}
            placeholder="e.g. 24"
            min="1"
            max="120"
            step="1"
            required
          />
        </Question>

        <Question
          n={7}
          question="How much do you expect data volume to grow per year, in %?"
          example="50 (data is 1.5× larger after 12 months)"
        >
          <NumInput
            value={growthPct}
            onChange={setGrowthPct}
            placeholder="e.g. 50 (use 0 for flat)"
            min="0"
            max="500"
            step="1"
          />
        </Question>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={estimate.isPending}>
            {estimate.isPending ? "Calculating..." : result ? "Recalculate" : "Calculate"}
          </Button>
          {estimate.isError && (
            <p className="text-sm text-destructive">Failed to calculate. Check your answers.</p>
          )}
        </div>
      </form>

      {result && (() => {
        const dbu = result.monthly_cost;
        const aws = awsMonthlyCost({
          regionCode: region,
          workers: result.chosen_workers,
          runtimeHours: result.runtime_minutes / 60,
          jobsPerDay: inputs.jobs_per_day,
          daysPerMonth: inputs.production_days_per_month,
        });
        const monthly = dbu + aws;
        const prodMonths = result.months ?? inputs.months ?? 24;
        const factor = result.monthly_growth_factor ?? 1;
        const geomSum = (m: number) =>
          Math.abs(factor - 1) < 1e-12
            ? m * prodMonths
            : (m * (Math.pow(factor, prodMonths) - 1)) / (factor - 1);
        const totalDbu = geomSum(dbu);
        const totalAws = geomSum(aws);
        const totalOverPeriod = totalDbu + totalAws;
        const finalMonth = monthly * Math.pow(factor, prodMonths - 1);
        const growth = result.annual_data_growth_pct ?? 0;
        return (
          <div className="rounded-lg border border-primary/20 bg-card p-5 space-y-4">
            <div>
              <p className="text-xs text-muted-foreground">
                {growth > 0 ? "Month 1 cost" : "Production monthly cost"}
              </p>
              <p className="text-2xl font-bold">{usd(monthly)}</p>
              {growth > 0 && (
                <p className="text-xs text-muted-foreground mt-2">
                  Month {prodMonths} (final): {usd(finalMonth)} · growing {growth}% / yr
                  (×{num(factor, 4)} per month)
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-2">
                Over {prodMonths} {prodMonths === 1 ? "month" : "months"} of production
              </p>
              <p className="text-3xl font-bold">{usd(totalOverPeriod)}</p>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Databricks (DBU)</dt>
                <dd className="font-mono text-lg">{usd(dbu)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">AWS EC2 (list)</dt>
                <dd className="font-mono text-lg">{usd(aws)}</dd>
              </div>
            </dl>
          </div>
        );
      })()}
    </div>
  );
}

function Question({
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

function NumInput({
  value,
  onChange,
  placeholder,
  min,
  max,
  step,
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <Input
      type="number"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      min={min}
      max={max}
      step={step}
      required={required}
      className="italic placeholder:italic"
    />
  );
}

function ComplexityRow({
  label,
  active,
  description,
}: {
  label: string;
  active: boolean;
  description: string;
}) {
  return (
    <p className={active ? "text-foreground" : "text-muted-foreground"}>
      <span className="font-medium">{label}:</span> {description}
    </p>
  );
}

