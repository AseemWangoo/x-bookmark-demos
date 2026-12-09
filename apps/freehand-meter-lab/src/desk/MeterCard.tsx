import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCost, formatElapsed, formatTokens } from "../../shared/meter.ts";
import { harnessLabel, type Harness, type Meter } from "../../shared/types.ts";

export function MeterCard({ harness, meter, idle }: { harness: Harness; meter: Meter | null; idle: string }) {
  return (
    <Card data-testid={`meter-${harness}`} className="min-h-0">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{harnessLabel(harness)} meter</CardTitle>
        {meter?.recorded ? (
          <Badge variant="outline" data-testid={`recorded-${harness}`}>
            recorded
          </Badge>
        ) : meter ? (
          <Badge variant="secondary">live</Badge>
        ) : (
          <Badge variant="outline">waiting</Badge>
        )}
      </CardHeader>
      <CardContent>
        {meter ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            <Stat label="Context" value={formatTokens(meter.contextTokens)} />
            <Stat label="In / out" value={`${formatTokens(meter.inputTokens)} / ${formatTokens(meter.outputTokens)}`} />
            <Stat label="Cached" value={meter.cachedTokens === null ? "n/a" : formatTokens(meter.cachedTokens)} />
            <Stat label="Cost" value={formatCost(meter)} />
            <Stat label="Elapsed" value={formatElapsed(meter.elapsedMs)} />
            <Stat label="Turn" value={String(meter.turn)} />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{idle}</p>
        )}
        {meter ? <p className="mt-3 font-mono text-xs leading-relaxed text-muted-foreground">{meter.statusLine}</p> : null}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
