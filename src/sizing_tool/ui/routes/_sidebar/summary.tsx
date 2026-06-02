import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  BarChart3,
  Brain,
  Calculator,
  Database,
  Download,
  Workflow,
} from "lucide-react";
import {
  WORKLOAD_KINDS,
  WORKLOAD_LABELS,
  type WorkloadKind,
  useCaseCost,
  useUseCasesStore,
} from "@/lib/use-cases-store";
import { awsMonthlyCost, hourlyPrice, regionLabel } from "@/lib/regions";
import { HeadsUp } from "@/components/heads-up";

export const Route = createFileRoute("/_sidebar/summary")({
  component: () => <Summary />,
});

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

const WORKLOAD_ICONS: Record<WorkloadKind, React.ReactNode> = {
  etl: <Workflow className="h-4 w-4" />,
  sql: <Database className="h-4 w-4" />,
  bi: <BarChart3 className="h-4 w-4" />,
  aiml: <Brain className="h-4 w-4" />,
};

function Summary() {
  const useCases = useUseCasesStore((s) => s.useCases);
  const region = useUseCasesStore((s) => s.region);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const payload = {
        region,
        use_cases: useCases.map((uc) => ({
          name: uc.name,
          region: uc.region,
          // ETL
          etl_enabled: uc.workloads.etl.enabled,
          etl_inputs: uc.workloads.etl.enabled ? uc.workloads.etl.etlInputs : null,
          etl_dev_enabled:
            uc.workloads.etl.enabled && !!uc.workloads.etl.etlDevEnabled,
          etl_dev_inputs:
            uc.workloads.etl.enabled && uc.workloads.etl.etlDevEnabled
              ? uc.workloads.etl.etlDevInputs
              : null,
          // SQL Analytics
          sql_enabled: uc.workloads.sql.enabled,
          sql_inputs: uc.workloads.sql.enabled ? uc.workloads.sql.sqlInputs : null,
          sql_dev_enabled:
            uc.workloads.sql.enabled && !!uc.workloads.sql.sqlDevEnabled,
          sql_dev_inputs:
            uc.workloads.sql.enabled && uc.workloads.sql.sqlDevEnabled
              ? uc.workloads.sql.sqlDevInputs
              : null,
          // BI
          bi_enabled: uc.workloads.bi.enabled,
          bi_live_enabled:
            uc.workloads.bi.enabled && !!uc.workloads.bi.biLiveEnabled,
          bi_live_inputs:
            uc.workloads.bi.enabled && uc.workloads.bi.biLiveEnabled
              ? uc.workloads.bi.biLiveInputs
              : null,
          bi_daily_enabled:
            uc.workloads.bi.enabled && !!uc.workloads.bi.biDailyEnabled,
          bi_daily_inputs:
            uc.workloads.bi.enabled && uc.workloads.bi.biDailyEnabled
              ? uc.workloads.bi.biDailyInputs
              : null,
          bi_dev_enabled:
            uc.workloads.bi.enabled && !!uc.workloads.bi.biDevEnabled,
          bi_dev_inputs:
            uc.workloads.bi.enabled && uc.workloads.bi.biDevEnabled
              ? uc.workloads.bi.biDevInputs
              : null,
          aiml_enabled: uc.workloads.aiml.enabled,
          aiml_training_enabled:
            uc.workloads.aiml.enabled && !!uc.workloads.aiml.aimlTrainingEnabled,
          aiml_training_inputs:
            uc.workloads.aiml.enabled && uc.workloads.aiml.aimlTrainingEnabled
              ? uc.workloads.aiml.aimlTrainingInputs
              : null,
          aiml_serving_enabled:
            uc.workloads.aiml.enabled && !!uc.workloads.aiml.aimlServingEnabled,
          aiml_serving_inputs:
            uc.workloads.aiml.enabled && uc.workloads.aiml.aimlServingEnabled
              ? uc.workloads.aiml.aimlServingInputs
              : null,
        })),
      };
      const res = await fetch("/api/export/xlsx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "barclays-sizing.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --- Per-use-case rollup with DBU / AWS split (over configured period) ---
  type UseCaseRollup = {
    id: string;
    name: string;
    monthly: number;
    prod: number;
    dev: number;
    total: number;
    dbu: number; // total DBU spend over configured periods
    aws: number; // total AWS spend over configured periods
  };

  const perUseCase: UseCaseRollup[] = useCases.map((uc) => {
    // Each use case carries its own region — fall back to the global default.
    const ucRegion = uc.region || region;
    const c = useCaseCost(uc, ucRegion);
    let dbu = 0;
    let aws = 0;

    // ETL prod
    if (
      uc.workloads.etl.enabled &&
      uc.workloads.etl.etlResult &&
      uc.workloads.etl.etlInputs
    ) {
      const r = uc.workloads.etl.etlResult;
      const i = uc.workloads.etl.etlInputs;
      const months = i.months ?? 24;
      dbu += r.monthly_cost * months;
      aws +=
        awsMonthlyCost({
          regionCode: ucRegion,
          workers: r.chosen_workers,
          runtimeHours: r.runtime_minutes / 60,
          jobsPerDay: i.jobs_per_day,
          daysPerMonth: i.production_days_per_month,
        }) * months;
    }
    // ETL dev
    if (
      uc.workloads.etl.enabled &&
      uc.workloads.etl.etlDevEnabled &&
      uc.workloads.etl.etlDevResult &&
      uc.workloads.etl.etlDevInputs
    ) {
      const r = uc.workloads.etl.etlDevResult;
      const i = uc.workloads.etl.etlDevInputs;
      dbu += r.monthly_dbu_cost * i.months;
      aws +=
        hourlyPrice(ucRegion) *
        (1 + r.workers_per_cluster) *
        r.num_clusters *
        i.hours_per_day *
        i.days_per_month *
        i.months;
    }
    // SQL prod
    if (uc.workloads.sql.enabled && uc.workloads.sql.sqlResult) {
      const r = uc.workloads.sql.sqlResult;
      dbu += r.dbu_monthly * r.months;
      aws += r.aws_monthly * r.months;
    }
    // SQL dev
    if (
      uc.workloads.sql.enabled &&
      uc.workloads.sql.sqlDevEnabled &&
      uc.workloads.sql.sqlDevResult
    ) {
      const r = uc.workloads.sql.sqlDevResult;
      dbu += r.dbu_monthly * r.months;
      aws += r.aws_monthly * r.months;
    }
    // BI Live + BI Daily + BI Dev
    if (uc.workloads.bi.enabled) {
      if (uc.workloads.bi.biLiveEnabled && uc.workloads.bi.biLiveResult) {
        const r = uc.workloads.bi.biLiveResult;
        dbu += r.dbu_monthly * r.months;
        aws += r.aws_monthly * r.months;
      }
      if (uc.workloads.bi.biDailyEnabled && uc.workloads.bi.biDailyResult) {
        const r = uc.workloads.bi.biDailyResult;
        dbu += r.dbu_monthly * r.months;
        aws += r.aws_monthly * r.months;
      }
      if (uc.workloads.bi.biDevEnabled && uc.workloads.bi.biDevResult) {
        const r = uc.workloads.bi.biDevResult;
        dbu += r.dbu_monthly * r.months;
        aws += r.aws_monthly * r.months;
      }
    }

    return {
      id: uc.id,
      name: uc.name,
      monthly: c.monthly,
      prod: c.prod.total,
      dev: c.dev.total,
      total: c.total,
      dbu,
      aws,
    };
  });

  // --- Per-domain totals: prod / dev / monthly + DBU / AWS split ---
  type DomainTotals = {
    prod: number;
    dev: number;
    monthly: number;
    dbu: number;
    aws: number;
  };
  const emptyDomain = (): DomainTotals => ({
    prod: 0,
    dev: 0,
    monthly: 0,
    dbu: 0,
    aws: 0,
  });
  const perDomain: Record<WorkloadKind, DomainTotals> = {
    etl: emptyDomain(),
    sql: emptyDomain(),
    bi: emptyDomain(),
    aiml: emptyDomain(),
  };
  for (const uc of useCases) {
    const ucRegion = uc.region || region;
    // ETL prod
    if (
      uc.workloads.etl.enabled &&
      uc.workloads.etl.etlResult &&
      uc.workloads.etl.etlInputs
    ) {
      const r = uc.workloads.etl.etlResult;
      const i = uc.workloads.etl.etlInputs;
      const months = i.months ?? 24;
      const dbuMonthly = r.monthly_cost;
      const awsMonthly = awsMonthlyCost({
        regionCode: ucRegion,
        workers: r.chosen_workers,
        runtimeHours: r.runtime_minutes / 60,
        jobsPerDay: i.jobs_per_day,
        daysPerMonth: i.production_days_per_month,
      });
      perDomain.etl.prod += (dbuMonthly + awsMonthly) * months;
      perDomain.etl.monthly += dbuMonthly + awsMonthly;
      perDomain.etl.dbu += dbuMonthly * months;
      perDomain.etl.aws += awsMonthly * months;
    }
    // ETL dev
    if (
      uc.workloads.etl.enabled &&
      uc.workloads.etl.etlDevEnabled &&
      uc.workloads.etl.etlDevResult &&
      uc.workloads.etl.etlDevInputs
    ) {
      const r = uc.workloads.etl.etlDevResult;
      const i = uc.workloads.etl.etlDevInputs;
      const awsMonthly =
        hourlyPrice(ucRegion) *
        (1 + r.workers_per_cluster) *
        r.num_clusters *
        i.hours_per_day *
        i.days_per_month;
      const monthly = r.monthly_dbu_cost + awsMonthly;
      perDomain.etl.dev += monthly * i.months;
      perDomain.etl.monthly += monthly;
      perDomain.etl.dbu += r.monthly_dbu_cost * i.months;
      perDomain.etl.aws += awsMonthly * i.months;
    }

    // SQL prod
    if (uc.workloads.sql.enabled && uc.workloads.sql.sqlResult) {
      const r = uc.workloads.sql.sqlResult;
      perDomain.sql.prod += r.total_cost;
      perDomain.sql.monthly += r.monthly_cost;
      perDomain.sql.dbu += r.dbu_monthly * r.months;
      perDomain.sql.aws += r.aws_monthly * r.months;
    }
    // SQL dev
    if (
      uc.workloads.sql.enabled &&
      uc.workloads.sql.sqlDevEnabled &&
      uc.workloads.sql.sqlDevResult
    ) {
      const r = uc.workloads.sql.sqlDevResult;
      perDomain.sql.dev += r.total_cost;
      perDomain.sql.monthly += r.monthly_cost;
      perDomain.sql.dbu += r.dbu_monthly * r.months;
      perDomain.sql.aws += r.aws_monthly * r.months;
    }

    // BI Live + Daily + Dev
    if (uc.workloads.bi.enabled) {
      if (uc.workloads.bi.biLiveEnabled && uc.workloads.bi.biLiveResult) {
        const r = uc.workloads.bi.biLiveResult;
        perDomain.bi.prod += r.total_cost;
        perDomain.bi.monthly += r.monthly_cost;
        perDomain.bi.dbu += r.dbu_monthly * r.months;
        perDomain.bi.aws += r.aws_monthly * r.months;
      }
      if (uc.workloads.bi.biDailyEnabled && uc.workloads.bi.biDailyResult) {
        const r = uc.workloads.bi.biDailyResult;
        perDomain.bi.prod += r.total_cost;
        perDomain.bi.monthly += r.monthly_cost;
        perDomain.bi.dbu += r.dbu_monthly * r.months;
        perDomain.bi.aws += r.aws_monthly * r.months;
      }
      if (uc.workloads.bi.biDevEnabled && uc.workloads.bi.biDevResult) {
        const r = uc.workloads.bi.biDevResult;
        perDomain.bi.dev += r.total_cost;
        perDomain.bi.monthly += r.monthly_cost;
        perDomain.bi.dbu += r.dbu_monthly * r.months;
        perDomain.bi.aws += r.aws_monthly * r.months;
      }
    }
  }

  const overallProd = perUseCase.reduce((s, u) => s + u.prod, 0);
  const overallDev = perUseCase.reduce((s, u) => s + u.dev, 0);
  const overall = overallProd + overallDev;
  const overallMonthly = useCases.reduce(
    (s, uc) => s + useCaseCost(uc, uc.region || region).monthly,
    0,
  );
  const overallDbu = perUseCase.reduce((s, u) => s + u.dbu, 0);
  const overallAws = perUseCase.reduce((s, u) => s + u.aws, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Calculator className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Cost Breakdown</h1>
          <p className="text-muted-foreground">
            Rollup across use cases and workload domains.
          </p>
        </div>
      </div>

      <HeadsUp />

      {/* Overall */}
      <Card className="border-primary/40 bg-primary/5">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-sm text-muted-foreground">
                Estimated total cost over the configured Dev + Prod periods
              </p>
              <p className="text-4xl font-bold">{usd(overall)}</p>
              <p className="text-xs text-muted-foreground mt-1">
                ≈ {usd(overallMonthly)} per active month — across{" "}
                {useCases.length}{" "}
                {useCases.length === 1 ? "use case" : "use cases"} in{" "}
                {regionLabel(region)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link to="/use-cases">Edit use cases</Link>
              </Button>
              <Button
                onClick={handleExport}
                disabled={exporting || useCases.length === 0}
              >
                <Download className="h-4 w-4 mr-1" />
                {exporting ? "Building..." : "Export to Excel"}
              </Button>
            </div>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Development</p>
              <p className="text-xl font-semibold font-mono">{usd(overallDev)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Production</p>
              <p className="text-xl font-semibold font-mono">{usd(overallProd)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Databricks (DBU)</p>
              <p className="text-xl font-semibold font-mono">{usd(overallDbu)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">AWS EC2</p>
              <p className="text-xl font-semibold font-mono">{usd(overallAws)}</p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground italic">
            AWS figures use on-demand pricing — check with EDP for the actual
            pricing you have.
          </p>
        </CardContent>
      </Card>

      {exportError && (
        <p className="text-sm text-destructive">{exportError}</p>
      )}

      {useCases.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <p className="text-muted-foreground">No use cases yet.</p>
            <Button asChild>
              <Link to="/use-cases">Add your first use case</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Per use case */}
          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle>By use case</CardTitle>
              <CardDescription>
                Each use case's total = Production + Development.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto] gap-x-5 gap-y-2 text-sm items-baseline">
                <div className="text-xs font-medium text-muted-foreground">
                  Use case
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Per month
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Development
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Production
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  DBU
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  AWS
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Total
                </div>
                {perUseCase.map((u) => (
                  <UseCaseRow key={u.id} u={u} />
                ))}
              </div>
              {useCases.length > 1 && (
                <>
                  <Separator className="my-3" />
                  <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto] gap-x-5 text-sm font-semibold">
                    <span>Total</span>
                    <span className="font-mono text-right">
                      {usd(overallMonthly)}
                    </span>
                    <span className="font-mono text-right">
                      {usd(overallDev)}
                    </span>
                    <span className="font-mono text-right">
                      {usd(overallProd)}
                    </span>
                    <span className="font-mono text-right">
                      {usd(overallDbu)}
                    </span>
                    <span className="font-mono text-right">
                      {usd(overallAws)}
                    </span>
                    <span className="font-mono text-right">{usd(overall)}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Per domain */}
          <Card className="border-primary/20">
            <CardHeader>
              <CardTitle>By workload domain</CardTitle>
              <CardDescription>
                Total for each workload type, split by Production and
                Development.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto] gap-x-5 gap-y-2 text-sm items-baseline">
                <div className="text-xs font-medium text-muted-foreground">
                  Workload
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Per month
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Development
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Production
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  DBU
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  AWS
                </div>
                <div className="text-xs font-medium text-muted-foreground text-right">
                  Total
                </div>
                {WORKLOAD_KINDS.map((k) => {
                  const d = perDomain[k];
                  return (
                    <div className="contents" key={k}>
                      <span className="flex items-center gap-2 font-medium">
                        {WORKLOAD_ICONS[k]}
                        {WORKLOAD_LABELS[k]}
                      </span>
                      <span className="font-mono text-right">{usd(d.monthly)}</span>
                      <span className="font-mono text-right">{usd(d.dev)}</span>
                      <span className="font-mono text-right">{usd(d.prod)}</span>
                      <span className="font-mono text-right">{usd(d.dbu)}</span>
                      <span className="font-mono text-right">{usd(d.aws)}</span>
                      <span className="font-mono text-right">
                        {usd(d.prod + d.dev)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <Separator className="my-3" />
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto_auto_auto] gap-x-5 text-sm font-semibold">
                <span>Total</span>
                <span className="font-mono text-right">{usd(overallMonthly)}</span>
                <span className="font-mono text-right">{usd(overallDev)}</span>
                <span className="font-mono text-right">{usd(overallProd)}</span>
                <span className="font-mono text-right">{usd(overallDbu)}</span>
                <span className="font-mono text-right">{usd(overallAws)}</span>
                <span className="font-mono text-right">{usd(overall)}</span>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function UseCaseRow({
  u,
}: {
  u: {
    id: string;
    name: string;
    monthly: number;
    prod: number;
    dev: number;
    total: number;
    dbu: number;
    aws: number;
  };
}) {
  return (
    <div className="contents">
      <Link
        to="/use-cases/$id"
        params={{ id: u.id }}
        className="font-medium hover:text-primary truncate"
      >
        {u.name}
      </Link>
      <span className="font-mono text-right">{usd(u.monthly)}</span>
      <span className="font-mono text-right">{usd(u.dev)}</span>
      <span className="font-mono text-right">{usd(u.prod)}</span>
      <span className="font-mono text-right">{usd(u.dbu)}</span>
      <span className="font-mono text-right">{usd(u.aws)}</span>
      <span className="font-mono text-right">{usd(u.total)}</span>
    </div>
  );
}
