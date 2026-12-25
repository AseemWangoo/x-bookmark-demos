import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ModelTurnView } from "../../shared/replay.ts";

export function ModelPane({
  turns,
  sourceLabel,
}: {
  turns: ModelTurnView[];
  sourceLabel: string;
}) {
  return (
    <Card data-panel="model" className="min-h-64 border-amber-300 bg-[#fff6ea]">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          Model
          <Badge>{sourceLabel}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-64">
          {turns.length === 0 ? (
            <p className="text-sm text-stone-700">
              Reasoning text and model turns appear here. This column is the model, not the demo harness.
            </p>
          ) : (
            <ol className="space-y-3">
              {turns.map((turn, index) => (
                <li key={`${turn.agentId}-${index}`} className="rounded-lg bg-[#fffdf8] p-3 ring-1 ring-amber-200">
                  <div className="mb-1 flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">{turn.agentId}</Badge>
                    <Badge variant="outline">{turn.finishReason || "turn"}</Badge>
                    <Badge>{turn.label}</Badge>
                    {turn.usageLabel ? <Badge variant="outline">{turn.usageLabel}</Badge> : null}
                  </div>
                  {turn.reasoning ? <p className="text-sm text-stone-800">{turn.reasoning}</p> : null}
                  {turn.content ? <p className="mt-2 text-sm text-stone-950">{turn.content}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
