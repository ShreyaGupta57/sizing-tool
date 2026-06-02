import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  BarChart3,
  Brain,
  Database,
  Trash2,
  Workflow,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EtlForm } from "@/components/etl-form";
import { EtlDevForm } from "@/components/etl-dev-form";
import { SqlForm } from "@/components/sql-form";
import { SqlDevForm } from "@/components/sql-dev-form";
import { BiDailyForm } from "@/components/bi-daily-form";
import { AimlTrainingForm, AimlServingForm } from "@/components/aiml-form";
import { RegionSelector } from "@/components/region-selector";
import {
  AIML_SERVING_DEFAULT_INPUTS,
  AIML_TRAINING_DEFAULT_INPUTS,
  BI_DAILY_DEFAULT_INPUTS,
  ETL_DEV_DEFAULT_INPUTS,
  SQL_DEFAULT_INPUTS,
  SQL_DEV_DEFAULT_INPUTS,
  WORKLOAD_LABELS,
  type WorkloadKind,
  useCaseCost,
  useUseCasesStore,
} from "@/lib/use-cases-store";

export const Route = createFileRoute("/_sidebar/use-cases/$id")({
  component: () => <UseCaseDetail />,
});

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

const WORKLOAD_ICONS: Record<WorkloadKind, React.ReactNode> = {
  etl: <Workflow className="h-5 w-5" />,
  sql: <Database className="h-5 w-5" />,
  bi: <BarChart3 className="h-5 w-5" />,
  aiml: <Brain className="h-5 w-5" />,
};

function UseCaseDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const useCase = useUseCasesStore((s) => s.useCases.find((u) => u.id === id));
  const setUseCaseRegion = useUseCasesStore((s) => s.setUseCaseRegion);
  const renameUseCase = useUseCasesStore((s) => s.renameUseCase);
  const deleteUseCase = useUseCasesStore((s) => s.deleteUseCase);
  const toggleWorkload = useUseCasesStore((s) => s.toggleWorkload);
  const setEtlInputs = useUseCasesStore((s) => s.setEtlInputs);
  const setEtlResult = useUseCasesStore((s) => s.setEtlResult);
  const toggleEtlDev = useUseCasesStore((s) => s.toggleEtlDev);
  const setEtlDevInputs = useUseCasesStore((s) => s.setEtlDevInputs);
  const setEtlDevResult = useUseCasesStore((s) => s.setEtlDevResult);
  const setSqlInputs = useUseCasesStore((s) => s.setSqlInputs);
  const setSqlResult = useUseCasesStore((s) => s.setSqlResult);
  const toggleSqlDev = useUseCasesStore((s) => s.toggleSqlDev);
  const setSqlDevInputs = useUseCasesStore((s) => s.setSqlDevInputs);
  const setSqlDevResult = useUseCasesStore((s) => s.setSqlDevResult);
  const toggleBiDev = useUseCasesStore((s) => s.toggleBiDev);
  const setBiDevInputs = useUseCasesStore((s) => s.setBiDevInputs);
  const setBiDevResult = useUseCasesStore((s) => s.setBiDevResult);
  const toggleBiLive = useUseCasesStore((s) => s.toggleBiLive);
  const setBiLiveInputs = useUseCasesStore((s) => s.setBiLiveInputs);
  const setBiLiveResult = useUseCasesStore((s) => s.setBiLiveResult);
  const toggleBiDaily = useUseCasesStore((s) => s.toggleBiDaily);
  const setBiDailyInputs = useUseCasesStore((s) => s.setBiDailyInputs);
  const setBiDailyResult = useUseCasesStore((s) => s.setBiDailyResult);
  const toggleAimlTraining = useUseCasesStore((s) => s.toggleAimlTraining);
  const setAimlTrainingInputs = useUseCasesStore((s) => s.setAimlTrainingInputs);
  const setAimlTrainingResult = useUseCasesStore((s) => s.setAimlTrainingResult);
  const toggleAimlServing = useUseCasesStore((s) => s.toggleAimlServing);
  const setAimlServingInputs = useUseCasesStore((s) => s.setAimlServingInputs);
  const setAimlServingResult = useUseCasesStore((s) => s.setAimlServingResult);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(useCase?.name ?? "");

  if (!useCase) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <p className="text-muted-foreground">Use case not found.</p>
            <Button asChild variant="outline">
              <Link to="/use-cases">Back to use cases</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const region = useCase.region;
  const cost = useCaseCost(useCase, region);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link to="/use-cases" className="flex items-center gap-1">
            <ArrowLeft className="h-4 w-4" />
            All use cases
          </Link>
        </Button>

        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  renameUseCase(useCase.id, nameDraft.trim() || useCase.name);
                  setEditingName(false);
                }}
                className="flex gap-2"
              >
                <Input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="text-2xl font-bold h-auto py-1"
                />
                <Button type="submit">Save</Button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(useCase.name);
                  setEditingName(true);
                }}
                className="text-left hover:opacity-80"
              >
                <h1 className="text-3xl font-bold">{useCase.name}</h1>
                <p className="text-xs text-muted-foreground mt-1">
                  Click to rename
                </p>
              </button>
            )}
          </div>
          <div className="text-right shrink-0 space-y-0.5">
            <p className="text-2xl font-bold">{usd(cost.total)}</p>
            <p className="text-xs text-muted-foreground">
              total (Dev {cost.dev.months}mo + Prod {cost.prod.months}mo)
            </p>
            <p className="text-xs text-muted-foreground">
              Dev {usd(cost.dev.total)} · Prod {usd(cost.prod.total)}
            </p>
          </div>
        </div>
      </div>

      <RegionSelector
        value={useCase.region}
        onChange={(code) => setUseCaseRegion(useCase.id, code)}
        label="AWS region (this use case)"
      />

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>Which workloads does this use case involve?</CardTitle>
          <CardDescription>
            Toggle the ones that apply, then fill in the sizing questions for
            each.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {(["etl", "sql", "bi", "aiml"] as WorkloadKind[]).map((k) => {
              const enabled = useCase.workloads[k].enabled;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleWorkload(useCase.id, k, !enabled)}
                  className={`flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors ${
                    enabled
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:border-primary/60"
                  }`}
                >
                  {WORKLOAD_ICONS[k]}
                  <span className="font-medium">{WORKLOAD_LABELS[k]}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {(useCase.workloads.etl.enabled ||
        useCase.workloads.sql.enabled ||
        useCase.workloads.bi.enabled ||
        useCase.workloads.aiml.enabled) && (
        <Tabs
          defaultValue={
            useCase.workloads.etl.enabled
              ? "etl"
              : useCase.workloads.sql.enabled
                ? "sql"
                : useCase.workloads.bi.enabled
                  ? "bi"
                  : "aiml"
          }
          className="space-y-6"
        >
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="etl" disabled={!useCase.workloads.etl.enabled}>
              <Workflow className="h-4 w-4 mr-2" /> ETL
            </TabsTrigger>
            <TabsTrigger value="sql" disabled={!useCase.workloads.sql.enabled}>
              <Database className="h-4 w-4 mr-2" /> SQL
            </TabsTrigger>
            <TabsTrigger value="bi" disabled={!useCase.workloads.bi.enabled}>
              <BarChart3 className="h-4 w-4 mr-2" /> BI
            </TabsTrigger>
            <TabsTrigger value="aiml" disabled={!useCase.workloads.aiml.enabled}>
              <Brain className="h-4 w-4 mr-2" /> AI / ML
            </TabsTrigger>
          </TabsList>

          <TabsContent value="etl" className="space-y-6">
            {useCase.workloads.etl.enabled && (
              <>
                <Card className="border-primary/20">
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Workflow className="h-5 w-5 text-primary" />
                        ETL — Development sizing
                </CardTitle>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.etl.etlDevEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleEtlDev(useCase.id, !useCase.workloads.etl.etlDevEnabled)
                }
              >
                {useCase.workloads.etl.etlDevEnabled
                  ? "Included"
                  : "Add development"}
              </Button>
            </CardHeader>
            {useCase.workloads.etl.etlDevEnabled && (
              <CardContent>
                <EtlDevForm
                  inputs={
                    useCase.workloads.etl.etlDevInputs ?? ETL_DEV_DEFAULT_INPUTS
                  }
                  result={useCase.workloads.etl.etlDevResult}
                  region={region}
                  onInputsChange={(inp) => setEtlDevInputs(useCase.id, inp)}
                  onResult={(r) => setEtlDevResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>

          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Workflow className="h-5 w-5 text-primary" />
                ETL — Production sizing
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EtlForm
                inputs={useCase.workloads.etl.etlInputs!}
                result={useCase.workloads.etl.etlResult}
                region={region}
                onInputsChange={(inp) => setEtlInputs(useCase.id, inp)}
                onResult={(r) => setEtlResult(useCase.id, r)}
              />
            </CardContent>
          </Card>
        </>
      )}
          </TabsContent>

          <TabsContent value="sql" className="space-y-6">
            {useCase.workloads.sql.enabled && (
        <>
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-primary" />
                  SQL Analytics — Development sizing
                </CardTitle>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.sql.sqlDevEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleSqlDev(useCase.id, !useCase.workloads.sql.sqlDevEnabled)
                }
              >
                {useCase.workloads.sql.sqlDevEnabled
                  ? "Included"
                  : "Add development"}
              </Button>
            </CardHeader>
            {useCase.workloads.sql.sqlDevEnabled && (
              <CardContent>
                <SqlDevForm
                  inputs={useCase.workloads.sql.sqlDevInputs ?? SQL_DEV_DEFAULT_INPUTS}
                  result={useCase.workloads.sql.sqlDevResult}
                  region={region}
                  onInputsChange={(inp) => setSqlDevInputs(useCase.id, inp)}
                  onResult={(r) => setSqlDevResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>

          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-primary" />
                SQL Analytics — Production sizing
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SqlForm
                inputs={useCase.workloads.sql.sqlInputs ?? SQL_DEFAULT_INPUTS}
                result={useCase.workloads.sql.sqlResult}
                region={region}
                onInputsChange={(inp) => setSqlInputs(useCase.id, inp)}
                onResult={(r) => setSqlResult(useCase.id, r)}
              />
            </CardContent>
          </Card>
        </>
      )}
          </TabsContent>

          <TabsContent value="bi" className="space-y-6">
            {useCase.workloads.bi.enabled && (
        <>
          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                BI — Production sizing
              </CardTitle>
              <CardDescription>
                Pick the dashboard refresh pattern(s) that apply. Most estates
                use a mix — exec dashboards on a daily refresh, ops dashboards
                live.
              </CardDescription>
              <div className="mt-3 rounded-md border bg-muted/30 p-3 text-xs space-y-2 text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">Live refresh:</span>{" "}
                  warehouse stays up during business hours; users querying
                  dashboards trigger warehouse activity. Cost scales with
                  concurrent users and uptime.
                </p>
                <p>
                  <span className="font-medium text-foreground">Once daily:</span>{" "}
                  a scheduled batch refresh runs once a day to pre-compute the
                  dataset. End users see the cached result instantly. Cost is
                  whatever it takes to run the daily refresh — no
                  user-concurrency component.
                </p>
              </div>
            </CardHeader>
          </Card>

          {/* Dev sub-toggle */}
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  BI — Development sizing
                </CardTitle>
                <CardDescription>
                  Building dashboards is the same work whether they end up
                  running live or on a daily refresh — devs query the
                  warehouse interactively to build and test. Same questions
                  and pricing as SQL Development.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.bi.biDevEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleBiDev(useCase.id, !useCase.workloads.bi.biDevEnabled)
                }
              >
                {useCase.workloads.bi.biDevEnabled
                  ? "Included"
                  : "Add development"}
              </Button>
            </CardHeader>
            {useCase.workloads.bi.biDevEnabled && (
              <CardContent>
                <SqlDevForm
                  inputs={useCase.workloads.bi.biDevInputs ?? SQL_DEV_DEFAULT_INPUTS}
                  result={useCase.workloads.bi.biDevResult}
                  region={region}
                  onInputsChange={(inp) => setBiDevInputs(useCase.id, inp)}
                  onResult={(r) => setBiDevResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>

          {/* Live refresh sub-toggle */}
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Live refresh dashboards
                </CardTitle>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.bi.biLiveEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleBiLive(useCase.id, !useCase.workloads.bi.biLiveEnabled)
                }
              >
                {useCase.workloads.bi.biLiveEnabled
                  ? "Included"
                  : "Add live refresh"}
              </Button>
            </CardHeader>
            {useCase.workloads.bi.biLiveEnabled && (
              <CardContent>
                <SqlForm
                  inputs={useCase.workloads.bi.biLiveInputs ?? SQL_DEFAULT_INPUTS}
                  result={useCase.workloads.bi.biLiveResult}
                  region={region}
                  onInputsChange={(inp) => setBiLiveInputs(useCase.id, inp)}
                  onResult={(r) => setBiLiveResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>

          {/* Daily refresh sub-toggle */}
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Once-daily refresh dashboards
                </CardTitle>
                <CardDescription>
                  Batch refresh — number of dashboards, refresh time per
                  dashboard, data per refresh.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.bi.biDailyEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleBiDaily(useCase.id, !useCase.workloads.bi.biDailyEnabled)
                }
              >
                {useCase.workloads.bi.biDailyEnabled
                  ? "Included"
                  : "Add daily refresh"}
              </Button>
            </CardHeader>
            {useCase.workloads.bi.biDailyEnabled && (
              <CardContent>
                <BiDailyForm
                  inputs={useCase.workloads.bi.biDailyInputs ?? BI_DAILY_DEFAULT_INPUTS}
                  result={useCase.workloads.bi.biDailyResult}
                  region={region}
                  onInputsChange={(inp) => setBiDailyInputs(useCase.id, inp)}
                  onResult={(r) => setBiDailyResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>
        </>
      )}
          </TabsContent>

          <TabsContent value="aiml" className="space-y-6">
            {useCase.workloads.aiml.enabled && (
        <>
          {/* Training sub-toggle */}
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Brain className="h-4 w-4 text-primary" />
                  Model Training (and retraining)
                </CardTitle>
                <CardDescription>
                  Periodic GPU jobs that train or retrain models. Pick the
                  model type, cadence, and data size — we'll auto-suggest a
                  GPU tier and hours per run.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.aiml.aimlTrainingEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleAimlTraining(
                    useCase.id,
                    !useCase.workloads.aiml.aimlTrainingEnabled,
                  )
                }
              >
                {useCase.workloads.aiml.aimlTrainingEnabled
                  ? "Included"
                  : "Add training"}
              </Button>
            </CardHeader>
            {useCase.workloads.aiml.aimlTrainingEnabled && (
              <CardContent>
                <AimlTrainingForm
                  inputs={
                    useCase.workloads.aiml.aimlTrainingInputs ??
                    AIML_TRAINING_DEFAULT_INPUTS
                  }
                  result={useCase.workloads.aiml.aimlTrainingResult}
                  region={region}
                  onInputsChange={(inp) => setAimlTrainingInputs(useCase.id, inp)}
                  onResult={(r) => setAimlTrainingResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>

          {/* Serving sub-toggle */}
          <Card className="border-primary/20">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Brain className="h-4 w-4 text-primary" />
                  Model Serving
                </CardTitle>
                <CardDescription>
                  Production endpoint that serves your trained model.
                  Concurrency = QPS × latency picks the right serving tier.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant={
                  useCase.workloads.aiml.aimlServingEnabled ? "default" : "outline"
                }
                onClick={() =>
                  toggleAimlServing(
                    useCase.id,
                    !useCase.workloads.aiml.aimlServingEnabled,
                  )
                }
              >
                {useCase.workloads.aiml.aimlServingEnabled
                  ? "Included"
                  : "Add serving"}
              </Button>
            </CardHeader>
            {useCase.workloads.aiml.aimlServingEnabled && (
              <CardContent>
                <AimlServingForm
                  inputs={
                    useCase.workloads.aiml.aimlServingInputs ??
                    AIML_SERVING_DEFAULT_INPUTS
                  }
                  result={useCase.workloads.aiml.aimlServingResult}
                  region={region}
                  onInputsChange={(inp) => setAimlServingInputs(useCase.id, inp)}
                  onResult={(r) => setAimlServingResult(useCase.id, r)}
                />
              </CardContent>
            )}
          </Card>
        </>
      )}
          </TabsContent>
        </Tabs>
      )}

      <Card className="border-destructive/30">
        <CardContent className="p-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Done with this use case? You can delete it.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => {
              if (confirm(`Delete "${useCase.name}"?`)) {
                deleteUseCase(useCase.id);
                navigate({ to: "/use-cases" });
              }
            }}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Delete use case
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function PlaceholderWorkload({ kind }: { kind: WorkloadKind }) {
  return (
    <Card className="border-primary/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {WORKLOAD_ICONS[kind]}
          {WORKLOAD_LABELS[kind]} sizing
        </CardTitle>
        <CardDescription>
          Calculator coming soon. This workload is selected for tracking but
          contributes $0 to the cost estimate today.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Sizing questions for {WORKLOAD_LABELS[kind]} will appear here once the
          calculator is built.
        </div>
      </CardContent>
    </Card>
  );
}
