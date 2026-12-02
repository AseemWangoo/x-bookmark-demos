import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { fetchMode, startRun, stepRun } from "@/lib/api";
import { DiffPane } from "@/desk/DiffPane";
import { Metrics } from "@/desk/Metrics";
import { ModeBanner } from "@/desk/ModeBanner";
import { SourcePane } from "@/desk/SourcePane";
import { StepTrace } from "@/desk/StepTrace";
import { TestPane } from "@/desk/TestPane";
import { FIXTURE_LABEL, FIXTURE_SOURCE, FIXTURE_TESTS, RECORDED_STEPS } from "../shared/fixture.ts";
import { formatTokPerSec, formatUsd } from "../shared/cost.ts";
import { statusLabel, type DeskMode, type LiveTarget, type ModePayload, type RunView } from "../shared/types.ts";

type Choice = "recorded" | "openrouter" | "bedrock";

export default function App() {
  const [mode, setMode] = useState<ModePayload | null>(null);
  const [source, setSource] = useState("");
  const [tests, setTests] = useState("");
  const [choice, setChoice] = useState<Choice>("recorded");
  const [run, setRun] = useState<RunView | null>(null);
  const [selected, setSelected] = useState<number | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [statusText, setStatusText] = useState("Load the fixture, then run the baseline.");

  useEffect(() => {
    const controller = new AbortController();
    void fetchMode(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setMode(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("The fix-loop API is not reachable.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!mode?.demo) return;
    let cancelled = false;
    const applyView = (view: RunView): void => {
      setRun(view);
      setSource(view.source);
      setTests(view.tests);
      setSelected(view.steps.at(-1)?.index);
      setStatusText(describe(view));
    };
    void (async () => {
      setSource(FIXTURE_SOURCE);
      setTests(FIXTURE_TESTS);
      setChoice("recorded");
      await wait(700);
      if (cancelled) return;
      const started = await startRun({
        source: FIXTURE_SOURCE,
        tests: FIXTURE_TESTS,
        mode: "recorded",
        target: "openrouter",
      });
      if (cancelled) return;
      applyView(started);
      let current = started;
      for (let i = 0; i < RECORDED_STEPS.length; i += 1) {
        await wait(1200);
        if (cancelled) return;
        current = await stepRun(current.id);
        if (cancelled) return;
        applyView(current);
      }
    })().catch((error: unknown) => {
      if (!cancelled) toast.error(error instanceof Error ? error.message : "Demo playback failed.");
    });
    return () => {
      cancelled = true;
    };
  }, [mode?.demo]);

  const step = run?.steps.find((item) => item.index === selected) ?? run?.steps.at(-1);

  async function onStart(): Promise<void> {
    if (pending) return;
    setPending(true);
    try {
      const view = await startRun({ source, tests, ...choicePayload(choice) });
      setRun(view);
      setSource(view.source);
      setSelected(undefined);
      setStatusText(describe(view));
      if (view.fallback) toast.message(view.fallback);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Baseline failed.");
    } finally {
      setPending(false);
    }
  }

  async function onStep(): Promise<void> {
    if (pending || !run) return;
    setPending(true);
    try {
      const view = await stepRun(run.id);
      setRun(view);
      setSource(view.source);
      setSelected(view.steps.at(-1)?.index);
      setStatusText(describe(view));
      if (view.fallback) toast.message(view.fallback);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Step failed.");
    } finally {
      setPending(false);
    }
  }

  function loadFixture(): void {
    setSource(FIXTURE_SOURCE);
    setTests(FIXTURE_TESTS);
    setRun(null);
    setSelected(undefined);
    setChoice("recorded");
    setStatusText("Fixture loaded. It is a hand-authored bug, not a live Ergo transcript.");
  }

  return (
    <div className="flex min-h-svh flex-col lg:h-svh lg:overflow-hidden">
      <header className="flex items-baseline justify-between gap-3 px-4 py-3">
        <div>
          <h1 id="desk-title" className="text-base font-medium tracking-tight">
            Ergo Fix Loop
          </h1>
          <p className="text-sm text-muted-foreground">Amazon Ergo proposes a patch. A local sandbox re-runs the tests.</p>
        </div>
        <Badge variant="outline" data-testid="run-badge">
            {runBadge(run?.status)}
          </Badge>
      </header>
      <ModeBanner mode={mode} run={run} />
      <main className="grid min-h-0 flex-1 gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
        <Card className="min-h-0">
          <CardHeader>
            <CardTitle>Editor</CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
            <form
              className="flex min-h-0 flex-1 flex-col gap-3"
              aria-labelledby="desk-title"
              onSubmit={(event) => {
                event.preventDefault();
                if (run && run.status === "needs_step") void onStep();
                else void onStart();
              }}
            >
              <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
                <legend className="mb-1 text-sm font-medium">Run mode</legend>
                <ChoiceRadio
                  name="run-mode"
                  value="recorded"
                  checked={choice === "recorded"}
                  onChange={setChoice}
                  label="Recorded demo"
                  testId="mode-recorded"
                />
                <ChoiceRadio
                  name="run-mode"
                  value="openrouter"
                  checked={choice === "openrouter"}
                  onChange={setChoice}
                  label="Live OpenRouter"
                  testId="mode-live"
                />
                <ChoiceRadio
                  name="run-mode"
                  value="bedrock"
                  checked={choice === "bedrock"}
                  onChange={setChoice}
                  label="Live Bedrock"
                  testId="mode-bedrock"
                />
              </fieldset>
              <p className="text-xs text-muted-foreground">
                Recorded is the default, even when a key is set. Live is opt-in. {FIXTURE_LABEL}
              </p>
              <SourcePane value={source} onChange={setSource} />
              <TestPane value={tests} onChange={setTests} />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Fix loop">
                <Button type="button" variant="outline" className="min-h-11" onClick={loadFixture} data-testid="load-fixture">
                  Load fixture
                </Button>
                <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={() => void onStart()} data-testid="run-baseline">
                  {pending && !run ? "Running baseline…" : "Run baseline"}
                </Button>
                <Button type="submit" className="min-h-11" disabled={pending || !run || run.status !== "needs_step"} data-testid="next-step">
                  {pending && run ? "Running step…" : "Next step"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <Card className="min-h-0">
          <CardHeader>
            <CardTitle>Loop</CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
            <p className="text-sm" role="status" data-testid="visible-status">
              {statusText}
            </p>
            <Metrics metrics={step?.metrics} />
            <div>
              <p className="mb-1 text-sm font-medium">Baseline</p>
              <ScrollArea className="h-40 rounded-lg bg-background/40 ring-1 ring-foreground/10">
                <pre className="p-3 font-mono text-xs whitespace-pre-wrap" data-testid="baseline-output">
                  {run ? (run.baseline.passed ? "Baseline passed.\n" : "Baseline failed.\n") + run.baseline.output : "No baseline yet."}
                </pre>
              </ScrollArea>
            </div>
            <DiffPane step={step} baseline={run?.baseline.output ?? ""} />
            <StepTrace steps={run?.steps ?? []} selected={step?.index} onSelect={setSelected} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function ChoiceRadio({
  name,
  value,
  checked,
  onChange,
  label,
  testId,
}: {
  name: string;
  value: Choice;
  checked: boolean;
  onChange: (value: Choice) => void;
  label: string;
  testId: string;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        data-testid={testId}
        onChange={() => onChange(value)}
      />
      {label}
    </label>
  );
}

function choicePayload(choice: Choice): { mode: DeskMode; target: LiveTarget } {
  switch (choice) {
    case "recorded":
      return { mode: "recorded", target: "openrouter" };
    case "openrouter":
      return { mode: "live", target: "openrouter" };
    case "bedrock":
      return { mode: "live", target: "bedrock" };
    default: {
      const never: never = choice;
      return never;
    }
  }
}

function runBadge(status: RunView["status"] | undefined): string {
  switch (status) {
    case undefined:
      return "idle";
    case "needs_step":
      return "in progress";
    case "passed":
      return "passed";
    case "capped":
      return "step cap";
    default: {
      const never: never = status;
      return never;
    }
  }
}

function describe(view: RunView): string {
  const last = view.steps.at(-1);
  if (!last) {
    return view.baseline.passed ? "Baseline tests passed." : "Baseline tests failed.";
  }
  const speed = formatTokPerSec(last.metrics.tokensPerSec);
  const kind = last.metrics.label === "recorded" ? "Recorded" : "Live";
  return `Step ${last.index}. ${statusLabel(last.status)}. ${kind} ${speed} tokens per second. Cost ${formatUsd(last.metrics.costUsd)}.`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
