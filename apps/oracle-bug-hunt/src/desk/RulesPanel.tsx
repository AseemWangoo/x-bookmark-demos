import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RuleView } from "../../shared/types.ts";

export function RulesPanel({ rules, pending }: { rules: RuleView[]; pending: boolean }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Rules</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-3" aria-live="polite">
          {rules.map((rule) => (
            <li key={rule.id} className="grid gap-1 border-b border-border pb-3 last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={rule.status} pending={pending} />
                <span className="font-mono text-xs text-muted-foreground">{rule.id}</span>
              </div>
              <p className="text-sm">{rule.statement}</p>
              <p className="text-xs text-muted-foreground">{rule.authority}</p>
              <p className="text-xs text-muted-foreground">{rule.limits}</p>
              {rule.status === "fail" && rule.smallestInput ? (
                <div className="mt-1 grid gap-1">
                  <p className="text-xs font-medium">
                    {rule.shrunk ? `Smallest failing input (shrunk ${rule.shrunk} times)` : "Failing input"}
                  </p>
                  <pre className="overflow-auto rounded-md bg-background/60 p-2 font-mono text-xs leading-5">
                    <code>{formatInput(rule.smallestInput)}</code>
                  </pre>
                  {rule.difference ? <p className="text-xs text-muted-foreground">{rule.difference}</p> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function formatInput(input: string): string {
  try {
    return JSON.stringify(JSON.parse(input), null, 2);
  } catch {
    return input;
  }
}

function StatusBadge({ status, pending }: { status: RuleView["status"]; pending: boolean }) {
  if (pending || status === "pending") return <Badge variant="outline">Running</Badge>;
  if (status === "pass") return <Badge variant="secondary">Pass</Badge>;
  return <Badge variant="destructive">Fail</Badge>;
}
