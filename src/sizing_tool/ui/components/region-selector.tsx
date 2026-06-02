import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Globe } from "lucide-react";
import { useUseCasesStore } from "@/lib/use-cases-store";
import { AWS_REGIONS } from "@/lib/regions";

/**
 * Compact region selector.
 *
 * Default mode: bound to the global default region (used when creating a
 * new use case).
 *
 * Controlled mode: pass `value` + `onChange` to scope it to a single use
 * case — that's how the per-use-case region selector on the detail page
 * works.
 */
export function RegionSelector({
  value,
  onChange,
  label = "AWS region",
}: {
  value?: string;
  onChange?: (code: string) => void;
  label?: string;
} = {}) {
  const globalRegion = useUseCasesStore((s) => s.region);
  const setGlobalRegion = useUseCasesStore((s) => s.setRegion);

  const isControlled = value !== undefined && onChange !== undefined;
  const current = isControlled ? value : globalRegion;
  const setCurrent = isControlled ? onChange : setGlobalRegion;

  return (
    <Card className="border-primary/20">
      <CardContent className="p-3 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Globe className="h-4 w-4 text-primary" />
          <Label htmlFor="region" className="text-sm font-medium">
            {label}
          </Label>
        </div>
        <Select value={current} onValueChange={setCurrent}>
          <SelectTrigger id="region" className="md:w-96">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AWS_REGIONS.map((r) => (
              <SelectItem key={r.code} value={r.code}>
                {r.label} — ${r.i3_2xlarge_hourly_usd.toFixed(4)}/hr
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground md:ml-auto">
          AWS on-demand pricing · check with EDP for actual rates
        </p>
      </CardContent>
    </Card>
  );
}
