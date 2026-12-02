import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { StepView } from "../../shared/types.ts";

export function DiffPane({ step, baseline }: { step: StepView | undefined; baseline: string }) {
  return (
    <div className="flex flex-col gap-2">
      {step ? <p className="text-sm text-muted-foreground">{step.explanation}</p> : null}
      <Tabs defaultValue="diff">
      <TabsList>
        <TabsTrigger value="diff">Diff</TabsTrigger>
        <TabsTrigger value="tests">Test output</TabsTrigger>
      </TabsList>
      <TabsContent value="diff">
        <ScrollArea className="h-48 rounded-lg bg-background/40 ring-1 ring-foreground/10">
          <pre className="p-3 font-mono text-xs leading-5" data-testid="diff">
            {step ? <DiffText diff={step.diff} /> : "Run the baseline, then take a step to see a diff."}
          </pre>
        </ScrollArea>
      </TabsContent>
      <TabsContent value="tests">
        <ScrollArea className="h-48 rounded-lg bg-background/40 ring-1 ring-foreground/10">
          <pre className="p-3 font-mono text-xs leading-5 whitespace-pre-wrap" data-testid="test-output">
            {step?.testOutput || baseline || "Test output shows up here."}
          </pre>
        </ScrollArea>
      </TabsContent>
    </Tabs>
    </div>
  );
}

function DiffText({ diff }: { diff: string }) {
  return diff.split("\n").map((line, index) => {
    const tone = line.startsWith("+") && !line.startsWith("+++")
      ? "text-emerald-300"
      : line.startsWith("-") && !line.startsWith("---")
        ? "text-red-300"
        : line.startsWith("@@")
          ? "text-muted-foreground"
          : "";
    return (
      <span key={`${index}-${line}`} className={`block ${tone}`}>
        {line || " "}
      </span>
    );
  });
}
