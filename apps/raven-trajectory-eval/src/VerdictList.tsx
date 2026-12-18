import { Badge } from "./components/ui/badge.tsx";
import type { EvidenceChip, VerdictView } from "./lib/verdicts.ts";

export function VerdictList({
  verdicts,
  onChip,
}: {
  verdicts: VerdictView[];
  onChip: (chip: EvidenceChip) => void;
}) {
  if (verdicts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-verdicts>
      {verdicts.map((verdict) => (
        <article key={verdict.questionId} data-verdict={verdict.questionId} className="rounded-lg border border-border px-2.5 py-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm">{verdict.instructions}</p>
            <Badge variant={verdict.status === "not_answered" ? "outline" : "secondary"}>{verdict.status === "not_answered" ? "not answered" : "answered"}</Badge>
          </div>
          <p className={headlineClass(verdict)}>{verdict.headline}</p>
          <p className="text-xs text-muted-foreground">{verdict.detail}</p>
          {verdict.confidence !== undefined ? <p className="mono text-muted-foreground">confidence {verdict.confidence.toFixed(2)}</p> : null}
          {verdict.probabilities ? (
            <p className="mono text-muted-foreground">
              {verdict.probabilities.map((row) => `${row.label} ${row.probability.toFixed(2)}`).join(" · ")}
            </p>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground">{verdict.provenance}</p>
          {verdict.quotes.length > 0 ? (
            <ul className="mt-1 flex flex-col gap-1">
              {verdict.quotes.map((quote) => (
                <li key={quote} className="mono text-foreground/80">
                  “{quote}”
                </li>
              ))}
            </ul>
          ) : null}
          {verdict.evidenceNote ? <p className="mt-1 text-xs text-muted-foreground">{verdict.evidenceNote}</p> : null}
          {verdict.chips.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {verdict.chips.map((chip, index) => (
                <button
                  key={`${chip.itemId}-${index}`}
                  type="button"
                  className="chip"
                  data-evidence-chip
                  data-target={chip.itemId}
                  onClick={() => onChip(chip)}
                >
                  <span className="text-xs font-medium">{chip.label}</span>
                  <span className="text-[0.65rem] text-muted-foreground">{chip.provenance}</span>
                </button>
              ))}
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function headlineClass(verdict: VerdictView): string {
  if (verdict.status !== "answered") return "mt-1 text-sm font-medium";
  if (verdict.headline.startsWith("Yes")) return "verdict-yes mt-1 text-sm font-medium";
  if (verdict.headline.startsWith("No")) return "verdict-no mt-1 text-sm font-medium";
  return "mt-1 text-sm font-medium";
}
