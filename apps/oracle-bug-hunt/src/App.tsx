import { useEffect, useState } from "react";
import { Loader2, Play, RotateCcw, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Banner } from "@/desk/Banner";
import { Examples } from "@/desk/Examples";
import { GapSummary } from "@/desk/GapSummary";
import { RulesPanel } from "@/desk/RulesPanel";
import { SourcePane } from "@/desk/SourcePane";
import { fetchMode, runOracles } from "@/lib/api";
import { LAWS } from "../shared/laws.ts";
import type { GapView, Implementation, ModePayload, OracleRunView, RuleView } from "../shared/types.ts";

let demoStarted = false;

export default function App() {
  const [mode, setMode] = useState<ModePayload | null>(null);
  const [implementation, setImplementation] = useState<Implementation>("buggy");
  const [rules, setRules] = useState<RuleView[]>(pendingRules());
  const [gaps, setGaps] = useState<GapView | null>(null);
  const [pending, setPending] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchMode(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setMode(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("The oracle desk API is not reachable.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!pending) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - started), 250);
    return () => clearInterval(id);
  }, [pending]);

  useEffect(() => {
    if (!mode?.demo) return;
    const id = window.setTimeout(() => {
      if (demoStarted) return;
      demoStarted = true;
      void (async () => {
        await wait(600);
        await execute("buggy");
        await wait(1500);
        await execute("fixed");
      })().catch((caught: unknown) => {
        toast.error(caught instanceof Error ? caught.message : "Demo playback failed.");
      });
    }, 0);
    return () => window.clearTimeout(id);
  }, [mode?.demo]);

  async function execute(next: Implementation): Promise<void> {
    setImplementation(next);
    setPending(true);
    setElapsed(0);
    setError(null);
    setRules(pendingRules());
    setGaps(null);
    try {
      const view = await runOracles(next);
      apply(view);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Oracle run failed.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  function apply(view: OracleRunView): void {
    setImplementation(view.implementation);
    setRules(view.rules);
    setGaps(view.gaps);
  }

  const seconds = Math.floor(elapsed / 1000);

  return (
    <div className="min-h-dvh">
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">
        <Banner mode={mode} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={pending} onClick={() => void execute(implementation)}>
            {pending ? <Loader2 className="animate-spin" /> : <Play />}
            {pending ? `Running ${seconds}s` : "Run oracles"}
          </Button>
          <Button type="button" variant="secondary" disabled={pending || implementation === "fixed"} onClick={() => void execute("fixed")}>
            <Wrench />
            Fix
          </Button>
          <Button type="button" variant="outline" disabled={pending || implementation === "buggy"} onClick={() => void execute("buggy")}>
            <RotateCcw />
            Show bugs
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="grid min-w-0 gap-4">
            <SourcePane implementation={implementation} />
            <Examples implementation={implementation} />
          </div>
          <div className="grid min-w-0 gap-4">
            <GapSummary gaps={gaps} pending={pending} />
            <RulesPanel rules={rules} pending={pending} />
          </div>
        </div>
      </main>
    </div>
  );
}

function pendingRules(): RuleView[] {
  return LAWS.map((law) => ({
    id: law.id,
    statement: law.statement,
    authority: law.authority,
    limits: law.limits,
    status: "pending",
  }));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
