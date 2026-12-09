import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { harnessLabel, type Harness } from "../../shared/types.ts";

export type CommandRow = {
  description: string;
  command: string;
  pending: boolean;
  exitCode: number | null;
  blocked: boolean;
  timedOut: boolean;
};

export function CommandStream({ harness, rows }: { harness: Harness; rows: CommandRow[] }) {
  return (
    <Card className="min-h-0">
      <CardHeader>
        <CardTitle>{harnessLabel(harness)} commands</CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-40">
          <ol className="flex flex-col gap-2 pr-3" data-testid={`commands-${harness}`}>
            {rows.length === 0 ? <li className="text-sm text-muted-foreground">Descriptions show up here as bash runs.</li> : null}
            {rows.map((row, index) => (
              <li key={`${row.description}-${index}`} className="rounded-md border border-border/70 px-2 py-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm">{row.description}</p>
                  <Badge variant={row.blocked || row.timedOut ? "destructive" : row.pending ? "outline" : "secondary"}>
                    {row.pending ? "running" : row.blocked ? "blocked" : row.timedOut ? "timeout" : `exit ${row.exitCode ?? "—"}`}
                  </Badge>
                </div>
                {row.command ? <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{row.command}</p> : null}
              </li>
            ))}
          </ol>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
