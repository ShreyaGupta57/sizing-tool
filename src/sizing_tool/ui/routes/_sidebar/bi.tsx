import { createFileRoute } from "@tanstack/react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BarChart3 } from "lucide-react";

export const Route = createFileRoute("/_sidebar/bi")({
  component: () => <BI />,
});

function BI() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <BarChart3 className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">BI Sizing</h1>
          <p className="text-muted-foreground">
            Estimate Databricks AI/BI dashboard and Genie sizing.
          </p>
        </div>
      </div>

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>Coming Soon</CardTitle>
          <CardDescription>
            BI sizing inputs will be added here.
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
