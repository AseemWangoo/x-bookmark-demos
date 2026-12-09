import { useEffect, useState } from "react";
import { Gauge, Play, Shield } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { fetchMode, fetchTask, streamRun } from "@/lib/api";
import { CommandStream, type CommandRow } from "@/desk/CommandStream";
import { HistoryPanel } from "@/desk/HistoryPanel";
import { MeterCard } from "@/desk/MeterCard";
import type { DeskEvent, Harness, HistoryRow, Meter, ModePayload, RunMode } from "../shared/types.ts";

type Lane = {
  commands: CommandRow[];
  rows: HistoryRow[];
  count: number;
  tokens: number;
  shrunk: boolean;
  note: string | null;
  meter: Meter | null;
  assistant: string;
  passed: boolean | null;
  error: string | null;
  running: boolean;
};

const emptyLane = (): Lane => ({
  commands: [],
  rows: [],
  count: 0,
  tokens: 0,
  shrunk: false,
  note: null,
  meter: null,
  assistant: "",
  passed: null,
  error: null,
  running: false,
});

export default function App() {
  const [mode, setMode] = useState<ModePayload | null>(null);
  const [runMode, setRunMode] = useState<RunMode>("recorded");
  const [source, setSource] = useState("");
  const [tests, setTests] = useState("");
  const [lanes, setLanes] = useState<Record<Harness, Lane>>({ freehand: emptyLane(), heavy: emptyLane() });
  const [statusText, setStatusText] = useState("Recorded playback is the default. Live is opt-in.");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([fetchMode(controller.signal), fetchTask(controller.signal)])
      .then(([nextMode, task]) => {
        if (controller.signal.aborted) return;
        setMode(nextMode);
        setSource(task.source);
        setTests(task.tests);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("The meter API is not reachable.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!mode?.demo) return;
    let cancelled = false;
    void (async () => {
      await wait(600);
      if (cancelled) return;
      await run("freehand", "recorded");
      if (cancelled) return;
      await wait(700);
      if (cancelled) return;
      await run("heavy", "recorded");
    })().catch((error: unknown) => {
      if (!cancelled) toast.error(error instanceof Error ? error.message : "Demo playback failed.");
    });
    return () => {
      cancelled = true;
    };
    // demo playback owns the sequence; manual runs use the buttons
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode?.demo]);

  function apply(harness: Harness, event: DeskEvent): void {
    setLanes((current) => {
      const lane = current[harness];
      const next = reduceLane(lane, event);
      return { ...current, [harness]: next };
    });
    if (event.type === "done") {
      setStatusText(event.passed ? `${label(harness)} finished with passing tests.` : `${label(harness)} stopped. ${event.error ?? ""}`.trim());
    }
    if (event.type === "error") toast.error(event.message);
    if (event.type === "transcript" && event.shrunk) {
      setStatusText(`${label(harness)} adopted a shorter transcript (${event.previousCount} → ${event.count} items).`);
    }
  }

  async function run(harness: Harness, chosen: RunMode): Promise<void> {
    setLanes((current) => ({ ...current, [harness]: { ...emptyLane(), running: true } }));
    setStatusText(chosen === "recorded" ? `Playing the recorded ${label(harness)} trace.` : `Live ${label(harness)} run on ${mode?.model ?? "the gateway"}.`);
    try {
      await streamRun({ harness, mode: chosen }, (event) => apply(harness, event));
    } catch (error) {
      const message = error instanceof Error ? error.message : "run failed";
      toast.error(message);
      setLanes((current) => ({ ...current, [harness]: { ...current[harness], running: false, error: message } }));
    }
  }

  const liveDisabled = !mode?.liveAvailable;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-start justify-between gap-3 px-4 py-3">
        <div>
          <h1 id="desk-title" className="flex items-center gap-2 text-base font-medium tracking-tight">
            <Gauge className="size-4 text-primary" aria-hidden="true" />
            Freehand Meter Lab
          </h1>
          <p className="text-sm text-muted-foreground">One bash tool, a transcript the model can prune, and a token / cost / time meter.</p>
        </div>
        <Badge variant="outline">{runMode === "recorded" ? "recorded" : "live"}</Badge>
      </header>
      <section className="mx-4 rounded-lg border border-border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground" data-testid="mode-banner">
        <p>
          Inspired by Microsoft Freehand (MIT). TypeScript reimplementation — not official, not affiliated, not endorsed.
          Official Freehand has no sandbox; this desk confines bash to a temp directory, drops inherited API keys, and kills the process group.
          Recorded numbers are labelled <span className="text-foreground">recorded</span>. arXiv:2612.02442 is the authors&apos; paper, not a result of this desk.
          Pins <span className="text-foreground">ai@7.1.0</span> and <span className="text-foreground">@ai-sdk/gateway@4.0.162</span>.
        </p>
        <p className="mt-1 font-mono text-[11px]">cd apps/freehand-meter-lab && bun install && bun run dev</p>
      </section>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Button type="button" size="sm" variant={runMode === "recorded" ? "default" : "outline"} onClick={() => setRunMode("recorded")}>
          Recorded
        </Button>
        <Button type="button" size="sm" variant={runMode === "live" ? "default" : "outline"} disabled={liveDisabled} onClick={() => setRunMode("live")}>
          Live
        </Button>
        <Button type="button" data-testid="run-freehand" disabled={lanes.freehand.running} onClick={() => void run("freehand", runMode)}>
          <Play aria-hidden="true" />
          Run Freehand-style
        </Button>
        <Button type="button" variant="secondary" data-testid="run-heavy" disabled={lanes.heavy.running} onClick={() => void run("heavy", runMode)}>
          <Shield aria-hidden="true" />
          Run Heavy preset
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {liveDisabled ? "Live needs AI_GATEWAY_API_KEY on the server. Recorded stays the default. " : null}
          {statusText}
        </p>
      </div>
      <main className="grid flex-1 gap-3 px-4 pb-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Fixture — make the failing tests pass</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <SourceBlock name="fare.ts" text={source} />
            <SourceBlock name="fare.test.ts" text={tests} />
          </CardContent>
        </Card>
        <MeterCard harness="freehand" meter={lanes.freehand.meter} idle="Run the Freehand-style trace. Context should drop when the transcript is pruned." />
        <MeterCard
          harness="heavy"
          meter={lanes.heavy.meter}
          idle="Heavy preset has not run. Same fixture, our own workflow prompt, a fixed 10s timeout, and a history that only grows."
        />
        <CommandStream harness="freehand" rows={lanes.freehand.commands} />
        <CommandStream harness="heavy" rows={lanes.heavy.commands} />
        <HistoryPanel harness="freehand" rows={lanes.freehand.rows} count={lanes.freehand.count} tokens={lanes.freehand.tokens} shrunk={lanes.freehand.shrunk} note={lanes.freehand.note} />
        <HistoryPanel harness="heavy" rows={lanes.heavy.rows} count={lanes.heavy.count} tokens={lanes.heavy.tokens} shrunk={lanes.heavy.shrunk} note={lanes.heavy.note} />
        {lanes.freehand.assistant || lanes.heavy.assistant ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Final reply</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm md:grid-cols-2">
              <p>{lanes.freehand.assistant}</p>
              <p>{lanes.heavy.assistant}</p>
            </CardContent>
          </Card>
        ) : null}
      </main>
    </div>
  );
}

function SourceBlock({ name, text }: { name: string; text: string }) {
  return (
    <div>
      <p className="mb-1 font-mono text-xs text-muted-foreground">{name}</p>
      <ScrollArea className="h-36 rounded-md border border-border">
        <pre className="p-2 text-[11px] leading-relaxed">{text || "Loading fixture…"}</pre>
      </ScrollArea>
    </div>
  );
}

function reduceLane(lane: Lane, event: DeskEvent): Lane {
  switch (event.type) {
    case "meta":
    case "task":
      return lane;
    case "description":
      return { ...lane, commands: [...lane.commands, { description: event.description, command: event.command, pending: true, exitCode: null, blocked: false, timedOut: false }] };
    case "command": {
      const commands = lane.commands.slice();
      let index = -1;
      for (let cursor = commands.length - 1; cursor >= 0; cursor -= 1) {
        const row = commands[cursor];
        if (row && row.pending && row.description === event.description) {
          index = cursor;
          break;
        }
      }
      const filled: CommandRow = {
        description: event.description,
        command: event.command,
        pending: false,
        exitCode: event.exitCode,
        blocked: event.blocked,
        timedOut: event.timedOut,
      };
      if (index >= 0) commands[index] = filled;
      else commands.push(filled);
      return { ...lane, commands };
    }
    case "transcript":
      return {
        ...lane,
        rows: event.rows,
        count: event.count,
        tokens: event.tokens,
        shrunk: lane.shrunk || event.shrunk,
        note: event.note ?? lane.note,
      };
    case "meter":
      return { ...lane, meter: event.meter };
    case "assistant":
      return { ...lane, assistant: event.text };
    case "done":
      return { ...lane, running: false, passed: event.passed, error: event.error };
    case "error":
      return { ...lane, error: event.message };
    default: {
      const unreachable: never = event;
      return unreachable;
    }
  }
}

function label(harness: Harness): string {
  switch (harness) {
    case "freehand":
      return "Freehand-style";
    case "heavy":
      return "Heavy preset";
    default: {
      const unreachable: never = harness;
      return unreachable;
    }
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
