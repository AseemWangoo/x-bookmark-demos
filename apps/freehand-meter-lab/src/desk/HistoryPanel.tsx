import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatTokens } from "../../shared/meter.ts";
import { harnessLabel, type Harness, type HistoryRow } from "../../shared/types.ts";

export function HistoryPanel({
  harness,
  rows,
  count,
  tokens,
  shrunk,
  note,
}: {
  harness: Harness;
  rows: HistoryRow[];
  count: number;
  tokens: number;
  shrunk: boolean;
  note: string | null;
}) {
  return (
    <Card className="min-h-0">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{harnessLabel(harness)} history</CardTitle>
        <Badge variant={shrunk ? "default" : "outline"} data-shrunk={shrunk ? "true" : "false"} data-testid={`history-count-${harness}`} aria-live="polite">
          {count} items · {formatTokens(tokens)} tok
        </Badge>
      </CardHeader>
      <CardContent className="min-h-0">
        {note ? <p className="mb-2 text-xs text-primary">{note}</p> : null}
        <ScrollArea className="h-52">
          <ol className="flex flex-col gap-1.5 pr-3">
            {rows.length === 0 ? <li className="text-sm text-muted-foreground">No transcript yet.</li> : null}
            {rows.map((row) => (
              <li key={row.id} className="history-row rounded-md bg-muted/60 px-2 py-1.5">
                <p className="text-xs font-medium">{row.title}</p>
                {row.detail ? <p className="truncate font-mono text-[11px] text-muted-foreground">{row.detail}</p> : null}
              </li>
            ))}
          </ol>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
