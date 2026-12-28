import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  CLAIMS_BOX_TITLE,
  CREDIT_LINE,
  END_TO_END_NOTE,
  FORMAT_NOTE,
  MEASURED_LABEL,
  PUBLISHER_CLAIMS,
  RECORDED_LABEL,
  RUN_COMMAND,
  SCRIPTED_NOTE,
  THIMORROW_NOTE,
  TOKEN_SCOPE_NOTE,
  UNOFFICIAL_LINE,
  VENDOR_NOTE,
} from "../shared/labels.ts";
import { TASK_STEPS } from "../shared/task.ts";
import type { HealthResponse, LaneId, LaneResult, LiveEvent, RunResult, StepResult } from "../shared/types.ts";
import { fetchHealth, runComparison } from "./lib/api.ts";
import { DiffPane } from "./panels/DiffPane.tsx";

type LaneLive = {
  label: string;
  status: "idle" | "running" | "done";
  steps: StepResult[];
  result: LaneResult | null;
};

const EMPTY_LANE: LaneLive = { label: "", status: "idle", steps: [], result: null };

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [runs, setRuns] = useState<1 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Ready to run the scripted Corner shop task.");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [bloodwright, setBloodwright] = useState<LaneLive>(EMPTY_LANE);
  const [playwright, setPlaywright] = useState<LaneLive>(EMPTY_LANE);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    void fetchHealth()
      .then(setHealth)
      .catch((err: unknown) =>
        setHealth({
          ok: false,
          runtime: "unknown",
          browser: null,
          browserError: err instanceof Error ? err.message : String(err),
        }),
      );
  }, []);

  const selected = TASK_STEPS[stepIndex] ?? TASK_STEPS[0]!;
  const bwStep = bloodwright.steps.find((step) => step.id === selected.id) ?? result?.bloodwright.steps.find((step) => step.id === selected.id);
  const pwStep = playwright.steps.find((step) => step.id === selected.id) ?? result?.playwright.steps.find((step) => step.id === selected.id);
  const maxTokens = useMemo(() => {
    const values = [...(result?.bloodwright.steps ?? bloodwright.steps), ...(result?.playwright.steps ?? playwright.steps)].map(
      (step) => step.tokens,
    );
    return Math.max(1, ...values);
  }, [bloodwright.steps, playwright.steps, result]);

  async function onRun() {
    setBusy(true);
    setError(null);
    setResult(null);
    setBloodwright({ ...EMPTY_LANE, status: "idle" });
    setPlaywright({ ...EMPTY_LANE, status: "idle" });
    setStepIndex(0);
    try {
      const next = await runComparison(runs, (event) => applyEvent(event));
      setResult(next);
      setStatus(`Finished ${next.runCount} run${next.runCount === 1 ? "" : "s"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function applyEvent(event: LiveEvent) {
    switch (event.type) {
      case "status":
        setStatus(event.message);
        return;
      case "lane_start":
        setStatus(`${event.label} · run ${event.runIndex + 1}/${event.runCount}`);
        updateLane(event.lane, (lane) => ({ ...lane, label: event.label, status: "running", steps: [] }));
        return;
      case "step":
        updateLane(event.lane, (lane) => ({ ...lane, steps: [...lane.steps, event.step] }));
        setStepIndex(TASK_STEPS.findIndex((step) => step.id === event.step.id));
        return;
      case "lane_end":
        updateLane(event.lane, () => ({
          label: event.result.label,
          status: "done",
          steps: event.result.steps,
          result: event.result,
        }));
        return;
      case "run_complete":
        setResult(event.result);
        return;
      case "error":
        setError(event.message);
        return;
      default: {
        const exhaustive: never = event;
        throw new Error(`Unhandled event: ${JSON.stringify(exhaustive)}`);
      }
    }
  }

  function updateLane(lane: LaneId, updater: (current: LaneLive) => LaneLive) {
    if (lane === "bloodwright") setBloodwright(updater);
    else setPlaywright(updater);
  }

  const browserReady = Boolean(health?.browser);
  const bwResult = result?.bloodwright ?? bloodwright.result;
  const pwResult = result?.playwright ?? playwright.result;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Bloodwright Agent Diff</h1>
          <p className="muted">
            Same scripted Corner shop task, two lanes, one Chromium binary. {SCRIPTED_NOTE}
          </p>
          <p className="mono">{RUN_COMMAND}</p>
        </div>
        <div className="header-meta">
          <Badge variant="outline">{health?.runtime ?? "detecting runtime"}</Badge>
          <Badge variant="outline">
            {health?.browser ? `${health.browser.path} · ${health.browser.version}` : health?.browserError ?? "looking for Chromium"}
          </Badge>
          <p>{CREDIT_LINE}</p>
          <p>{UNOFFICIAL_LINE}</p>
          <p className="muted">{VENDOR_NOTE}</p>
        </div>
      </header>

      <section className="controls">
        <ToggleGroup
          type="single"
          value={String(runs)}
          onValueChange={(value) => {
            if (value === "1" || value === "3") setRuns(Number(value) as 1 | 3);
          }}
          variant="outline"
        >
          <ToggleGroupItem value="1">1 run</ToggleGroupItem>
          <ToggleGroupItem value="3">Run 3 times</ToggleGroupItem>
        </ToggleGroup>
        <Button data-run="comparison" onClick={() => void onRun()} disabled={busy || !browserReady}>
          {busy ? "Running comparison…" : "Run comparison"}
        </Button>
        <p className="status" data-status={busy ? "running" : "idle"}>
          {status}
        </p>
      </section>

      {error ? <p className="error">{error}</p> : null}
      {!browserReady && health ? <p className="error">{health.browserError}</p> : null}

      <section className="lanes">
        <LaneCard title="Lane 1" lane={bloodwright} fallback="Bloodwright MCP path" />
        <LaneCard title="Lane 2" lane={playwright} fallback="stock Playwright" />
      </section>

      <Card data-panel="comparison">
        <CardHeader>
          <CardTitle>Live comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="muted">
            {MEASURED_LABEL}
            {result ? ` · ${result.browser.path} · ${result.browser.version} · ${result.runtime} · ${result.runCount} run${result.runCount === 1 ? "" : "s"}` : ""}
            {result?.source === "recorded" && result.recordedAt ? ` · ${RECORDED_LABEL} ${result.recordedAt}` : ""}
          </p>
          <p className="muted">{SCRIPTED_NOTE}</p>
          <div className="metrics">
            <Metric label="Wall time" left={formatMs(bwResult?.wallMs)} right={formatMs(pwResult?.wallMs)} />
            <Metric
              label="Peak sampled PSS"
              left={formatPss(bwResult)}
              right={formatPss(pwResult)}
            />
            <Metric label="Returned bytes" left={formatNum(bwResult?.totalBytes)} right={formatNum(pwResult?.totalBytes)} />
            <Metric label="o200k_base tokens" left={formatNum(bwResult?.totalTokens)} right={formatNum(pwResult?.totalTokens)} />
          </div>
          <div className="bars" data-panel="token-bars">
            {TASK_STEPS.map((step) => {
              const left = (result?.bloodwright.steps ?? bloodwright.steps).find((item) => item.id === step.id);
              const right = (result?.playwright.steps ?? playwright.steps).find((item) => item.id === step.id);
              return (
                <div key={step.id} className="bar-row">
                  <span>{step.action}</span>
                  <Bar value={left?.tokens ?? 0} max={maxTokens} tone="bw" />
                  <Bar value={right?.tokens ?? 0} max={maxTokens} tone="pw" />
                </div>
              );
            })}
          </div>
          <p className="muted">{TOKEN_SCOPE_NOTE}</p>
          <p className="muted">{FORMAT_NOTE}</p>
          <p className="muted">{END_TO_END_NOTE}</p>
        </CardContent>
      </Card>

      <Card data-panel="timeline">
        <CardHeader>
          <CardTitle>Step timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="timeline">
            {TASK_STEPS.map((step, index) => {
              const left = (result?.bloodwright.steps ?? bloodwright.steps).find((item) => item.id === step.id);
              const right = (result?.playwright.steps ?? playwright.steps).find((item) => item.id === step.id);
              return (
                <li key={step.id}>
                  <button type="button" className={index === stepIndex ? "active" : ""} onClick={() => setStepIndex(index)}>
                    <strong>{step.action}</strong>
                    <span>
                      BW {left ? `${Math.round(left.durationMs)} ms · ${left.tokens} tok` : "—"} · PW{" "}
                      {right ? `${Math.round(right.durationMs)} ms · ${right.tokens} tok` : "—"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      <Card data-panel="diff">
        <CardHeader>
          <CardTitle>Diff view · {selected.action}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="diff-nav">
            <Button variant="outline" disabled={stepIndex === 0} onClick={() => setStepIndex((value) => value - 1)}>
              Previous step
            </Button>
            <Button
              variant="outline"
              disabled={stepIndex >= TASK_STEPS.length - 1}
              onClick={() => setStepIndex((value) => value + 1)}
            >
              Next step
            </Button>
            {bwStep ? (
              <span className="muted">
                isDiff: {String(bwStep.isDiff)} · changed: {String(bwStep.changed)}
              </span>
            ) : null}
          </div>
          <div className="diff-grid">
            <DiffPane
              title="Bloodwright MCP returned text"
              text={bwStep?.output ?? ""}
              empty="Run the comparison to see the exact Bloodwright output for this step."
            />
            <DiffPane
              title="Playwright ariaSnapshot"
              text={pwStep?.checkpoint ? pwStep.output : pwStep ? "(no snapshot checkpoint at this step)" : ""}
              empty="Playwright snapshots at the same checkpoints."
            />
          </div>
        </CardContent>
      </Card>

      <Card data-panel="claims" className="claims">
        <CardHeader>
          <CardTitle>{CLAIMS_BOX_TITLE}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul>
            {PUBLISHER_CLAIMS.map((claim) => (
              <li key={claim}>{claim}</li>
            ))}
          </ul>
          <p>{THIMORROW_NOTE}</p>
        </CardContent>
      </Card>
    </div>
  );
}

function LaneCard({ title, lane, fallback }: { title: string; lane: LaneLive; fallback: string }) {
  return (
    <Card data-lane={title}>
      <CardHeader>
        <CardTitle>
          {title}: {lane.label || fallback}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="muted">{lane.status}</p>
        <p>{lane.steps.length} / {TASK_STEPS.length} steps</p>
        {lane.result ? (
          <p>
            {Math.round(lane.result.wallMs)} ms · {lane.result.memoryNote}
            {lane.result.peakPssKb !== null ? ` · ${lane.result.peakPssKb} kB` : ""}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Metric({ label, left, right }: { label: string; left: string; right: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{left}</strong>
      <strong>{right}</strong>
    </div>
  );
}

function Bar({ value, max, tone }: { value: number; max: number; tone: "bw" | "pw" }) {
  return (
    <div className={`bar bar-${tone}`}>
      <i style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
      <em>{value}</em>
    </div>
  );
}

function formatMs(value: number | undefined): string {
  return value === undefined ? "—" : `${Math.round(value)} ms`;
}

function formatNum(value: number | undefined): string {
  return value === undefined ? "—" : String(value);
}

function formatPss(lane: LaneResult | null | undefined): string {
  if (!lane) return "—";
  if (lane.peakPssKb === null) return lane.memoryNote;
  return `${lane.peakPssKb} kB`;
}
