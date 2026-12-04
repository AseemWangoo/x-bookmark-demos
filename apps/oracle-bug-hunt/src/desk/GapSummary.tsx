import type { GapView } from "../../shared/types.ts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function GapSummary({ gaps, pending }: { gaps: GapView | null; pending: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Gap check</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {pending ? <p>Running Vitest, then oracle-gaps…</p> : null}
        {!pending && !gaps ? <p className="text-muted-foreground">Run oracles to count killed mutants and gaps.</p> : null}
        {gaps ? <Counts gaps={gaps} /> : null}
      </CardContent>
    </Card>
  );
}

function Counts({ gaps }: { gaps: GapView }) {
  const derived =
    gaps.derivedKillRate === null ? "n/a" : `${Math.round(gaps.derivedKillRate * 1000) / 10}%`;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-6">
        <Count label="Killed" value={String(gaps.killed)} />
        <Count label="Gaps" value={String(gaps.gaps)} />
        <Count label="Mutants" value={String(gaps.mutants)} />
        <Count label="Unowned" value={String(gaps.unowned)} />
        <Count label="Derived" value={derived} />
      </div>
      <p className="text-xs text-muted-foreground">
        Derived = killed / (killed + gaps), {derived}. Not a library mutationScore. Official counts are the killed and
        gaps figures from the oracle-gaps summary line.
      </p>
      {gaps.sample !== null ? (
        <p className="text-xs text-muted-foreground">
          Bounded sample of {gaps.sample} mutants per file (<code>--sample {gaps.sample}</code>). Not a full campaign.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Full gap check. No --sample bound.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Passed <code>--contexts {gaps.contexts}</code>. The CLI default is parallelism minus 2, at most 16.
        {gaps.provisional ? " Provisional: a baseline law failed, so failing laws do not judge mutants." : ""}
      </p>
      {gaps.provisionalNote ? <p className="text-xs">{gaps.provisionalNote}</p> : null}
      <pre className="max-h-28 w-full max-w-full overflow-auto whitespace-pre-wrap break-all rounded-md bg-background/60 p-2 font-mono text-xs leading-5">
        <code>{`${gaps.summaryLine}\n${gaps.doneLine}\n${gaps.command}`}</code>
      </pre>
    </div>
  );
}

function Count({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-2xl font-medium tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
