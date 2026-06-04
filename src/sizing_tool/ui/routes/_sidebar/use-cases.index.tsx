import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  estimateBiDaily,
  estimateEtl,
  estimateEtlDev,
  estimateSql,
} from "@/lib/api";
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
  ArrowRight,
  Plus,
  Trash2,
  Layers,
  Calculator,
} from "lucide-react";
import { HeadsUp } from "@/components/heads-up";
import {
  WORKLOAD_LABELS,
  useCaseCost,
  useCaseEnabledWorkloads,
  useCaseMonthlyCost,
  useCaseSizedWorkloads,
  useUseCasesStore,
} from "@/lib/use-cases-store";
import { hourlyPrice } from "@/lib/regions";

export const Route = createFileRoute("/_sidebar/use-cases/")({
  component: () => <UseCasesList />,
});

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);

function UseCasesList() {
  const useCases = useUseCasesStore((s) => s.useCases);
  const addUseCase = useUseCasesStore((s) => s.addUseCase);
  const deleteUseCase = useUseCasesStore((s) => s.deleteUseCase);
  const region = useUseCasesStore((s) => s.region);
  const setRegion = useUseCasesStore((s) => s.setRegion);
  const hasSeededExample = useUseCasesStore((s) => s.hasSeededExample);
  const hydrated = useUseCasesStore((s) => s.hydrated);
  const seedExample = useUseCasesStore((s) => s.seedExample);
  const setEtlResult = useUseCasesStore((s) => s.setEtlResult);
  const setEtlDevResult = useUseCasesStore((s) => s.setEtlDevResult);
  const setSqlResult = useUseCasesStore((s) => s.setSqlResult);
  const setBiLiveResult = useUseCasesStore((s) => s.setBiLiveResult);
  const setBiDailyResult = useUseCasesStore((s) => s.setBiDailyResult);
  const navigate = useNavigate();
  const [newName, setNewName] = useState("");
  const seedRanRef = useRef(false);

  // Wait until Lakebase hydration is done, then if the user has zero use
  // cases seed an example so they land on a populated app instead of a blank
  // slate. Gating on `hydrated` avoids racing the hydration: without it the
  // effect fires on first render (when useCases is empty pre-hydration) and
  // creates a duplicate.
  useEffect(() => {
    if (seedRanRef.current) return;
    if (!hydrated) return;
    if (useCases.length > 0) return;
    seedRanRef.current = true;
    const id = seedExample();
    const store = useUseCasesStore.getState();
    const uc = store.useCases.find((u) => u.id === id);
    if (!uc) return;
    const etl = uc.workloads.etl.etlInputs!;
    const etlDev = uc.workloads.etl.etlDevInputs!;
    const sql = uc.workloads.sql.sqlInputs!;
    const biLive = uc.workloads.bi.biLiveInputs!;
    const biDaily = uc.workloads.bi.biDailyInputs!;
    const ucRegion = uc.region || region;
    estimateEtl({ ...etl, region: ucRegion }).then((r) => setEtlResult(id, r.data)).catch(() => {});
    estimateEtlDev({ ...etlDev, region: ucRegion }).then((r) => setEtlDevResult(id, r.data)).catch(() => {});
    estimateSql({ ...sql, region: ucRegion }).then((r) => setSqlResult(id, r.data)).catch(() => {});
    estimateSql({ ...biLive, region: ucRegion })
      .then((r) => setBiLiveResult(id, r.data))
      .catch(() => {});
    estimateBiDaily({ ...biDaily, region: ucRegion })
      .then((r) => setBiDailyResult(id, r.data))
      .catch(() => {});
  }, [
    hydrated,
    hasSeededExample,
    useCases.length,
    region,
    seedExample,
    setEtlResult,
    setEtlDevResult,
    setSqlResult,
    setBiLiveResult,
    setBiDailyResult,
  ]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = addUseCase(newName);
    setNewName("");
    navigate({ to: "/use-cases/$id", params: { id } });
  };

  const totalCost = useCases.reduce((s, u) => s + useCaseMonthlyCost(u, region), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Layers className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Use Cases</h1>
          <p className="text-muted-foreground">
            Add a use case for each workload you want to size. Each one can
            include ETL, SQL Analytics, BI, and AI / ML components.
          </p>
        </div>
      </div>

      <HeadsUp />

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>Add a use case</CardTitle>
          <CardDescription>
            Name it something memorable, e.g. "Customer Onboarding" or
            "Fraud Detection".
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="flex gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Use case name"
              className="flex-1"
            />
            <Button type="submit" disabled={!newName.trim()}>
              <Plus className="h-4 w-4 mr-1" />
              Add
            </Button>
          </form>
        </CardContent>
      </Card>

      {useCases.length > 0 && (
        <div className="space-y-3">
          {useCases.map((uc) => {
            const enabled = useCaseEnabledWorkloads(uc);
            const sized = useCaseSizedWorkloads(uc);
            const breakdown = useCaseCost(uc, region);
            const cost = breakdown.total;
            return (
              <Card key={uc.id} className="border-primary/20 hover:border-primary/40 transition-colors">
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-lg font-semibold truncate">{uc.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {enabled.length === 0 ? (
                        <Badge variant="secondary">No workloads selected</Badge>
                      ) : (
                        enabled.map((k) => (
                          <Badge
                            key={k}
                            variant={sized.includes(k) ? "default" : "outline"}
                          >
                            {WORKLOAD_LABELS[k]}
                            {sized.includes(k) ? " ✓" : ""}
                          </Badge>
                        ))
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {sized.length} of {enabled.length || "—"} workloads sized
                    </p>
                  </div>
                  <div className="text-right space-y-0.5 shrink-0">
                    <p className="text-xl font-bold">{usd(cost)}</p>
                    <p className="text-xs text-muted-foreground">
                      Dev {usd(breakdown.dev.total)} · Prod{" "}
                      {usd(breakdown.prod.total)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <Button asChild size="sm">
                      <Link
                        to="/use-cases/$id"
                        params={{ id: uc.id }}
                        className="flex items-center gap-1"
                      >
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Delete "${uc.name}"?`)) deleteUseCase(uc.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <Card className="border-primary/20">
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  Estimated total cost across all use cases
                </p>
                <p className="text-2xl font-bold">{usd(totalCost)}</p>
              </div>
              <Button asChild variant="outline">
                <Link to="/summary" className="flex items-center gap-1">
                  <Calculator className="h-4 w-4" />
                  View full breakdown
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
