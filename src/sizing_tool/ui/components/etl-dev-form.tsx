import { useState } from "react";
import { useEstimateEtlDev } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  type EtlDevInputs,
  type EtlDevResult,
  useUseCasesStore,
} from "@/lib/use-cases-store";
import { hourlyPrice } from "@/lib/regions";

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

export function EtlDevForm({
  inputs,
  result,
  region,
  onInputsChange,
  onResult,
}: {
  inputs: EtlDevInputs;
  result: EtlDevResult | undefined;
  region: string;
  onInputsChange: (inputs: EtlDevInputs) => void;
  onResult: (result: EtlDevResult | undefined) => void;
}) {
  const [devs, setDevs] = useState(String(inputs.developers));
  const [hours, setHours] = useState(String(inputs.hours_per_day));
  const [days, setDays] = useState(String(inputs.days_per_month));
  const [months, setMonths] = useState(String(inputs.months ?? 6));

  const estimate = useEstimateEtlDev({
    mutation: {
      onSuccess: (data) => onResult(data.data),
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: EtlDevInputs = {
      developers: parseInt(devs, 10),
      hours_per_day: parseFloat(hours),
      days_per_month: parseInt(days, 10),
      months: parseInt(months, 10) || 6,
    };
    onInputsChange(next);
    estimate.mutate(next);
  };

  // Live AWS cost for the result preview
  const awsMonthly = result
    ? hourlyPrice(region) *
      (1 + result.workers_per_cluster) *
      result.num_clusters *
      parseFloat(hours || "0") *
      parseInt(days || "0", 10)
    : 0;
  const totalMonthly = result ? result.monthly_dbu_cost + awsMonthly : 0;
  const devMonths = result?.months ?? inputs.months ?? 6;
  const totalOverPeriod = totalMonthly * devMonths;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field
          n={1}
          question="How many developers will work on this ETL pipeline?"
          example="3 developers"
        >
          <Input
            type="number"
            min="0"
            step="1"
            value={devs}
            onChange={(e) => setDevs(e.target.value)}
            className="italic placeholder:italic"
            placeholder="e.g. 3"
            required
          />
        </Field>

        <Field
          n={2}
          question="How many hours per day will each developer use the cluster?"
          example="6 hours"
        >
          <Input
            type="number"
            min="0.5"
            step="0.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="italic placeholder:italic"
            placeholder="e.g. 6"
            required
          />
        </Field>

        <Field
          n={3}
          question="How many working days a month do they develop?"
          example="20 days"
        >
          <Input
            type="number"
            min="1"
            max="31"
            step="1"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="italic placeholder:italic"
            placeholder="e.g. 20"
            required
          />
        </Field>

        <Field
          n={4}
          question="How many months will the development phase last?"
          example="6 months"
        >
          <Input
            type="number"
            min="1"
            max="120"
            step="1"
            value={months}
            onChange={(e) => setMonths(e.target.value)}
            className="italic placeholder:italic"
            placeholder="e.g. 6"
            required
          />
        </Field>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={estimate.isPending}>
            {estimate.isPending
              ? "Calculating..."
              : result
                ? "Recalculate"
                : "Calculate"}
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
            <p className="text-xs text-muted-foreground">
              Development monthly cost
            </p>
            <p className="text-2xl font-bold">{usd(totalMonthly)}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Over {devMonths} {devMonths === 1 ? "month" : "months"} of development
            </p>
            <p className="text-3xl font-bold">{usd(totalOverPeriod)}</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                Databricks (All Purpose, $0.50/DBU)
              </dt>
              <dd className="font-mono text-lg">
                {usd(result.monthly_dbu_cost)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">AWS EC2 (list)</dt>
              <dd className="font-mono text-lg">{usd(awsMonthly)}</dd>
            </div>
          </dl>

        </div>
      )}
    </div>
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
        <p className="text-xs text-muted-foreground italic">
          Example: {example}
        </p>
      </div>
    </div>
  );
}

