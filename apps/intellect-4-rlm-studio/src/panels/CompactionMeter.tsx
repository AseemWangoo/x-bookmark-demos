import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DEMO_BUDGET_LABEL } from "../../shared/labels.ts";
import { meterPercent } from "../../shared/compaction.ts";
import type { CompactionView } from "../../shared/replay.ts";

export function CompactionMeter({
  used,
  budget,
  label,
  compactions,
}: {
  used: number;
  budget: number;
  label: string;
  compactions: CompactionView[];
}) {
  const percent = meterPercent(used, budget);
  return (
    <Card data-panel="meter" className="min-h-48 bg-[#eaf1f6]">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          Context compaction
          <Badge variant="outline">{DEMO_BUDGET_LABEL}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="block text-sm text-stone-800" htmlFor="demo-budget-meter">
          Estimated context {used} / {budget} tokens ({percent}%) against the {DEMO_BUDGET_LABEL}
        </label>
        <progress
          id="demo-budget-meter"
          max={budget}
          value={used}
          aria-label={`Context against the ${DEMO_BUDGET_LABEL}`}
        />
        <p className="text-xs text-stone-700">
          This meter uses a small {DEMO_BUDGET_LABEL}, not the model&apos;s 1,048,576-token window. Label: {label}
        </p>
        {compactions.length === 0 ? (
          <p className="text-sm text-stone-700">Compaction events and the handoff summary will show here.</p>
        ) : (
          <ul className="space-y-2">
            {compactions.map((event, index) => (
              <li key={`${event.summary}-${index}`} className="rounded-md bg-[#f7fbfe] p-2 text-xs ring-1 ring-slate-300">
                <div className="mb-1 flex flex-wrap gap-2">
                  <Badge>{event.label}</Badge>
                  <span>
                    {event.before} → {event.after} / {event.budget}
                  </span>
                </div>
                <p>{event.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
