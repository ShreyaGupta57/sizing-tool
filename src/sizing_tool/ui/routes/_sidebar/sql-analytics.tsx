import { createFileRoute } from "@tanstack/react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Database } from "lucide-react";

export const Route = createFileRoute("/_sidebar/sql-analytics")({
  component: () => <SqlAnalytics />,
});

function SqlAnalytics() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Database className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">SQL Analytics Sizing</h1>
          <p className="text-muted-foreground">
            Estimate Databricks SQL warehouse sizing and DBU costs.
          </p>
        </div>
      </div>

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>Coming Soon</CardTitle>
          <CardDescription>
            SQL Analytics sizing inputs will be added here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
            This workload page is not yet built.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
