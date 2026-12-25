import { useEffect, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { KernelStepView } from "../../shared/replay.ts";

export function KernelSteps({ steps, kernelLabel }: { steps: KernelStepView[]; kernelLabel: string }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [steps.length]);
  return (
    <Card data-panel="kernel" className="min-h-56 bg-[#f4efe6]">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          Kernel steps
          <Badge variant="outline">{kernelLabel}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-72">
          {steps.length === 0 ? (
            <p className="text-sm text-stone-700">Kernel steps appear here after run_python. Code, stdout, and errors stay in this panel.</p>
          ) : (
            <ol className="space-y-3">
              {steps.map((step) => (
                <li key={`${step.agentId}-${step.step}-${step.code.slice(0, 12)}`} className="rounded-lg bg-[#fffaf3] p-3 ring-1 ring-stone-300">
                  <div className="mb-1 flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">{step.agentId}</Badge>
                    <Badge variant="outline">step {step.step}</Badge>
                    <Badge variant="outline">{step.durationMs} ms</Badge>
                    <Badge>{step.label}</Badge>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs text-stone-900">{step.code}</pre>
                  {step.stdout ? <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-emerald-900">{step.stdout}</pre> : null}
                  {step.error ? <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-red-800">{step.error}</pre> : null}
                </li>
              ))}
            </ol>
          )}
          <div ref={endRef} />
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
