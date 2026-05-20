import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useEstimateEtl } from "@/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { RotateCcw, Workflow } from "lucide-react";

export const Route = createFileRoute("/_sidebar/etl")({
  component: () => <Etl />,
});

type Complexity = "simple" | "medium" | "complex";
type ComputeMode = "classic" | "serverless";

// Dummy answers from the spec — first-version example
const DUMMY = {
  computeMode: "classic" as ComputeMode,
  complexity: "complex" as Complexity,
  inputGb: "32",
  jobsPerDay: "1",
  runtimeSla: "12",
  workerNodes: "4",
  productionDays: "30",
};

const COMPLEXITY_SECONDS: Record<Complexity, number> = {
  simple: 30,
  medium: 60,
  complex: 90,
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

function Etl() {
  const [computeMode, setComputeMode] = useState<ComputeMode>(DUMMY.computeMode);
  const [complexity, setComplexity] = useState<Complexity>(DUMMY.complexity);
  const [inputGb, setInputGb] = useState<string>(DUMMY.inputGb);
  const [jobsPerDay, setJobsPerDay] = useState<string>(DUMMY.jobsPerDay);
  const [runtimeSla, setRuntimeSla] = useState<string>(DUMMY.runtimeSla);
  const [workerNodes, setWorkerNodes] = useState<string>(DUMMY.workerNodes);
  const [productionDays, setProductionDays] = useState<string>(DUMMY.productionDays);

  const estimate = useEstimateEtl();
  const result = estimate.data?.data;

  const resetToDummy = () => {
    setComputeMode(DUMMY.computeMode);
    setComplexity(DUMMY.complexity);
    setInputGb(DUMMY.inputGb);
    setJobsPerDay(DUMMY.jobsPerDay);
    setRuntimeSla(DUMMY.runtimeSla);
    setWorkerNodes(DUMMY.workerNodes);
    setProductionDays(DUMMY.productionDays);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    estimate.mutate({
      compute_mode: computeMode,
      complexity,
      input_gb: parseFloat(inputGb),
      jobs_per_day: parseInt(jobsPerDay, 10),
      worker_nodes: parseInt(workerNodes, 10),
      production_days_per_month: parseInt(productionDays, 10),
      runtime_sla_minutes: runtimeSla ? parseFloat(runtimeSla) : null,
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Workflow className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">ETL Sizing</h1>
          <p className="text-muted-foreground">
            Answer the questions below to get a Databricks DBU and cost
            estimate for your ETL workload.
          </p>
        </div>
      </div>

      {/* Questionnaire */}
      <Card className="border-primary/20">
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Your ETL workload</CardTitle>
            <CardDescription>
              We&apos;ll hardcode the rest: i3.2xlarge driver + workers, 8
              cores/node, 2 DBUs/node, 128 MB Spark partitions, complexity
              timing of 30 / 60 / 90 seconds per partition.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resetToDummy}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Reset to dummy
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-8">
            <Question
              n={1}
              question="How much data does each run process, in GB?"
              example="32 GB"
              usage="More data takes longer to process, so it pushes the runtime and cost up."
            >
              <NumInput
                value={inputGb}
                onChange={setInputGb}
                placeholder="e.g. 32"
                min="0.1"
                step="0.1"
                required
              />
            </Question>

            <Question
              n={2}
              question="How complex is the ETL logic?"
              example="Complex"
              usage="More complex logic takes longer per chunk of data, so the runtime goes up."
            >
              <Select
                value={complexity}
                onValueChange={(v) => setComplexity(v as Complexity)}
              >
                <SelectTrigger className="italic">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="simple">Simple</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="complex">Complex</SelectItem>
                </SelectContent>
              </Select>
            </Question>

            <Question
              n={3}
              question="How many times does this job run per day?"
              example="1"
              usage="More runs per day means more total compute, which raises the monthly cost."
            >
              <NumInput
                value={jobsPerDay}
                onChange={setJobsPerDay}
                placeholder="e.g. 1"
                min="1"
                step="1"
                required
              />
            </Question>

            <Question
              n={4}
              question="How many days a month is the job in production?"
              example="30"
              usage="We use this to scale your daily cost up to a monthly figure."
            >
              <NumInput
                value={productionDays}
                onChange={setProductionDays}
                placeholder="e.g. 30"
                min="1"
                max="31"
                step="1"
                required
              />
            </Question>

            <Question
              n={5}
              question="How fast do you need each run to finish, in minutes? (optional)"
              example="12 minutes"
              usage="If you give us a target, we'll suggest a cluster size that should hit it. Leave blank if you don't have one."
            >
              <NumInput
                value={runtimeSla}
                onChange={setRuntimeSla}
                placeholder="e.g. 12 (leave blank if none)"
                min="0"
                step="1"
              />
            </Question>

            <Question
              n={6}
              question="How many workers do you want in the cluster?"
              example="4"
              usage="More workers finish each run faster but cost more per hour. Fewer workers are cheaper per hour but take longer."
            >
              <NumInput
                value={workerNodes}
                onChange={setWorkerNodes}
                placeholder="e.g. 4"
                min="1"
                step="1"
                required
              />
            </Question>

            <Question
              n={7}
              question="Which compute type do you want to price?"
              example="Classic"
              usage="Classic is cheaper per unit but starts more slowly. Serverless costs a bit more per unit but starts in seconds — better for frequent or short jobs. We'll show both prices so you can compare."
            >
              <Select
                value={computeMode}
                onValueChange={(v) => setComputeMode(v as ComputeMode)}
              >
                <SelectTrigger className="italic">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="classic">Classic</SelectItem>
                  <SelectItem value="serverless">Serverless</SelectItem>
                </SelectContent>
              </Select>
            </Question>

            <div className="flex items-center gap-3 pt-2">
              <Button type="submit" size="lg" disabled={estimate.isPending}>
                {estimate.isPending ? "Calculating..." : "Submit & calculate"}
              </Button>
              {estimate.isError && (
                <p className="text-sm text-destructive">
                  Failed to calculate. Check your answers and try again.
                </p>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Result */}
      {result && (
        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle>Estimate</CardTitle>
            <CardDescription>
              {computeMode === "classic" ? "Classic" : "Serverless"} monthly
              cost for this workload.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <p className="text-4xl font-bold">{usd(result.monthly_cost)}</p>
              <p className="text-xs text-muted-foreground">per month</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge
                variant={
                  result.recommended_compute_mode === computeMode
                    ? "default"
                    : "secondary"
                }
              >
                Recommended: {result.recommended_compute_mode}
              </Badge>
              {result.suggested_workers !== null &&
                result.suggested_workers !== undefined && (
                  <Badge variant="outline">
                    Suggested workers for SLA: {result.suggested_workers}
                  </Badge>
                )}
            </div>

            <Separator />

            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <Row label="Partitions" value={num(result.partitions, 0)} />
              <Row label="Iterations" value={num(result.iterations)} />
              <Row
                label="Runtime per run"
                value={`${num(result.runtime_minutes)} min`}
              />
              <Row
                label="Cluster DBU / hr"
                value={num(result.cluster_dbu_per_hour)}
              />
              <Row label="DBUs per run" value={num(result.dbus_per_run)} />
              <Row label="DBUs per month" value={num(result.dbus_per_month)} />
              <Row
                label="Classic monthly"
                value={usd(result.monthly_classic_cost)}
              />
              <Row
                label="Serverless monthly"
                value={usd(result.monthly_serverless_cost)}
              />
            </dl>
          </CardContent>
        </Card>
      )}

      {/* Explanation */}
      {result && (
        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle>How the calculation works</CardTitle>
            <CardDescription>
              Step-by-step using your answers. Complexity ={" "}
              {COMPLEXITY_SECONDS[complexity]} sec/partition.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3 text-sm">
              <Step
                n={1}
                title="Convert GB to MB"
                formula="Input MB = Input GB × 1024"
                math={`${inputGb} × 1024 = ${num(result.input_mb, 0)} MB`}
              />
              <Step
                n={2}
                title="Partitions"
                formula="Partitions = Input MB / 128"
                math={`${num(result.input_mb, 0)} / 128 = ${num(result.partitions, 0)}`}
              />
              <Step
                n={3}
                title="Spark slots"
                formula="Slots = Workers × 8 cores"
                math={`${workerNodes} × 8 = ${result.spark_slots}`}
              />
              <Step
                n={4}
                title="Iterations"
                formula="Iterations = Partitions / Slots"
                math={`${num(result.partitions, 0)} / ${result.spark_slots} = ${num(result.iterations)}`}
              />
              <Step
                n={5}
                title="Runtime"
                formula="Runtime min = Iterations × Complexity sec / 60"
                math={`${num(result.iterations)} × ${result.complexity_seconds} / 60 = ${num(result.runtime_minutes)} min`}
              />
              <Step
                n={6}
                title="Cluster DBU / hr"
                formula="Cluster DBU/hr = 2 driver + (2 × workers)"
                math={`2 + (2 × ${workerNodes}) = ${num(result.cluster_dbu_per_hour)}`}
              />
              <Step
                n={7}
                title="DBUs per run"
                formula="DBUs/run = Cluster DBU/hr × Runtime hours"
                math={`${num(result.cluster_dbu_per_hour)} × ${num(result.runtime_hours, 4)} = ${num(result.dbus_per_run)}`}
              />
              <Step
                n={8}
                title="DBUs per month"
                formula="DBUs/mo = DBUs/run × Jobs/day × Days/mo"
                math={`${num(result.dbus_per_run)} × ${jobsPerDay} × ${productionDays} = ${num(result.dbus_per_month)}`}
              />
              <Step
                n={9}
                title="Monthly cost (Classic)"
                formula="Monthly = DBUs/mo × $0.23"
                math={`${num(result.dbus_per_month)} × 0.23 = ${usd(result.monthly_classic_cost)}`}
              />
              <Step
                n={10}
                title="Monthly cost (Serverless)"
                formula="Monthly = DBUs/mo × $0.34"
                math={`${num(result.dbus_per_month)} × 0.34 = ${usd(result.monthly_serverless_cost)}`}
              />
              {result.suggested_workers !== null &&
                result.suggested_workers !== undefined && (
                  <Step
                    n={11}
                    title="Suggested workers for SLA"
                    formula="Workers = CEIL(Partitions / ((SLA × 60 / Complexity sec) × 8))"
                    math={`CEIL(${num(result.partitions, 0)} / ((${runtimeSla} × 60 / ${result.complexity_seconds}) × 8)) = ${result.suggested_workers}`}
                  />
                )}
            </ol>

            <Separator className="my-5" />

            <div className="text-sm space-y-2">
              <p className="font-semibold">One-line version</p>
              <p className="font-mono text-xs bg-muted/50 p-3 rounded">
                Monthly = (((Input GB × 1024 / 128) / (Workers × 8)) ×
                Complexity sec / 3600) × (2 + Workers × 2) × Jobs/day × Days/mo
                × DBU price
              </p>
              <p className="text-muted-foreground text-xs">
                Complexity sec = 30 / 60 / 90; DBU price = $0.23 Classic or
                $0.34 Serverless.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Question({
  n,
  question,
  example,
  usage,
  children,
}: {
  n: number;
  question: string;
  example: string;
  usage: string;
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
        <p className="text-xs text-muted-foreground">
          <span className="font-medium not-italic">How it&apos;s used:</span>{" "}
          {usage}
        </p>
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono">{value}</dd>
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
      <Badge variant="outline" className="h-6 shrink-0">
        {n}
      </Badge>
      <div className="flex-1 space-y-1">
        <p className="font-medium">{title}</p>
        <p className="font-mono text-xs text-muted-foreground">{formula}</p>
        <p className="font-mono text-xs">{math}</p>
      </div>
    </li>
  );
}
