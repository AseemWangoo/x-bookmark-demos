import type { Meter } from "../../shared/types.ts";

export function MeterPanel({ meter }: { meter: Meter | null }) {
  const source = meter?.source ?? null;
  return (
    <section aria-labelledby="meter-heading" data-testid="meter" className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="meter-heading" className="text-sm font-medium">
          Meter
        </h2>
        <p data-testid="meter-source" className="text-xs tracking-wide uppercase">
          {source === null ? "Waiting" : source}
        </p>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Stat label="Time to first token" testId="meter-ttft" value={meter ? formatMs(meter.ttftMs) : "—"} note={source} />
        <Stat label="Tokens per second" testId="meter-rate" value={meter ? formatRate(meter.tokensPerSec) : "—"} note={source} />
        <Stat label="Elapsed" testId="meter-elapsed" value={meter ? formatMs(meter.elapsedMs) : "—"} note={source} />
        <Stat
          label="Output tokens"
          testId="meter-tokens"
          value={meter?.outputTokens === null || meter === null ? "—" : String(meter.outputTokens)}
          note={source}
        />
      </dl>
      <p className="mt-2 text-xs text-muted-foreground" data-testid="meter-detail">
        {meter
          ? `${meter.provider} · ${meter.model} · reasoning ${meter.reasoning} · ${meter.counter}`
          : "TTFT is wall-clock time to the first content token. Tokens/sec uses reported usage, or is labeled estimate."}
      </p>
      {source === "recorded" ? (
        <p className="mt-1 text-xs text-muted-foreground">These figures are the saved fixture, not a measurement of this playback.</p>
      ) : null}
    </section>
  );
}

function Stat({ label, value, note, testId }: { label: string; value: string; note: string | null; testId: string }) {
  const labeled = note && value !== "—" ? `${value} ${note}` : value;
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="font-mono text-sm tabular-nums">
        {labeled}
      </dd>
    </div>
  );
}

function formatMs(value: number | null): string {
  if (value === null) return "—";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

function formatRate(value: number | null): string {
  if (value === null) return "—";
  return value.toFixed(1);
}
