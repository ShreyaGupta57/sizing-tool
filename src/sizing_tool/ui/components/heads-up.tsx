import { Info } from "lucide-react";

export function HeadsUp() {
  return (
    <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
      <Info className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
      <div className="flex-1 space-y-3 text-sm">
        <p>
          <span className="font-semibold text-amber-200">Heads up:</span>{" "}
          <span className="text-amber-100/90">
            this is a sizing <em>estimator</em>. We recommend running an MVP to
            see real costs in your environment, then working with EDP and the
            Databricks team to extrapolate from there.
          </span>
        </p>
        <ul className="list-disc pl-5 space-y-1 text-amber-100/80 text-[0.9rem]">
          <li>
            <span className="font-medium text-amber-100">AWS EC2</span> uses
            on-demand list pricing for your selected region —{" "}
            <span className="font-medium text-amber-100">
              check with EDP for your actual contracted rates
            </span>
            .
          </li>
          <li>
            <span className="font-medium text-amber-100">No data growth</span>{" "}
            is modelled — each month assumes the same volume you entered.
          </li>
          <li>
            <span className="font-medium text-amber-100">
              Pricing and SKUs evolve
            </span>{" "}
            as Databricks ships new features and capabilities — revisit this
            estimate at least{" "}
            <span className="font-medium text-amber-100">once a quarter</span>{" "}
            to capture changes that affect your workloads.
          </li>
        </ul>
      </div>
    </div>
  );
}
