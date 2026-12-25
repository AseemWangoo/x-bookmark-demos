import { useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DEMO_BUDGET_TOKENS } from "../shared/limits.ts";
import {
  ARXIV_URL,
  BLOG_URL,
  CLAIM_TAG,
  CREDIT_LINE,
  DEFAULT_EFFORT,
  EFFORTS,
  HARNESS_LABEL,
  HF_CARD_URL,
  KERNEL_LABEL,
  LIVE_LABEL,
  LIVE_PENDING_LABEL,
  REPLAY_LABEL,
  SIMULATED_KERNEL_LABEL,
  UNOFFICIAL_LINE,
  isEffort,
  type Effort,
} from "../shared/labels.ts";
import { PRESETS, presetById, type PresetId } from "../shared/presets.ts";
import { applyEvent, emptyView, type StudioView } from "../shared/replay.ts";
import { eventsInReplayOrder, type TraceEvent } from "../shared/trace.ts";
import { fixtureForPreset } from "./lib/fixtures.ts";
import { currentKey, forgetKey, holdKey } from "./lib/key.ts";
import { fetchHealth, fetchSamples } from "./live/kernel.ts";
import { runLiveLoop } from "./live/loop.ts";
import { CompactionMeter } from "./panels/CompactionMeter.tsx";
import { FinalAnswer } from "./panels/FinalAnswer.tsx";
import { KernelSteps } from "./panels/KernelSteps.tsx";
import { ModelPane } from "./panels/ModelPane.tsx";
import { SubagentTree } from "./panels/SubagentTree.tsx";
import { VariableInspector } from "./panels/VariableInspector.tsx";

type Mode = "replay" | "live";

export default function App() {
  const [mode, setMode] = useState<Mode>("replay");
  const [presetId, setPresetId] = useState<PresetId>("parallel-code-triage");
  const [effort, setEffort] = useState<Effort>(DEFAULT_EFFORT);
  const [customPrompt, setCustomPrompt] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keyHeld, setKeyHeld] = useState(false);
  const [view, setView] = useState<StudioView>(() => emptyView(DEMO_BUDGET_TOKENS, REPLAY_LABEL));
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kernelLabel, setKernelLabel] = useState(KERNEL_LABEL);
  const historyRef = useRef<TraceEvent[]>([]);
  const cancelRef = useRef(false);
  const pauseRef = useRef(false);

  const preset = presetById(presetId);
  const hasLiveOutput = mode === "live" && (view.modelTurns.length > 0 || view.finalAnswer !== null);
  const sourceLabel = mode === "replay" ? REPLAY_LABEL : hasLiveOutput ? LIVE_LABEL : LIVE_PENDING_LABEL;

  useEffect(() => {
    void fetchHealth()
      .then((health) => setKernelLabel(health.kernelLabel))
      .catch(() => setKernelLabel(SIMULATED_KERNEL_LABEL));
  }, []);

  const claimNote = useMemo(
    () =>
      `If a benchmark number is shown, it is a ${CLAIM_TAG}. This studio does not measure those scores.`,
    [],
  );

  function resetView(label: string) {
    historyRef.current = [];
    setView(emptyView(DEMO_BUDGET_TOKENS, label));
    setError(null);
  }

  function pushEvent(event: TraceEvent) {
    historyRef.current = [...historyRef.current, event];
    setView((current) => applyEvent(current, event, historyRef.current));
  }

  async function playReplay() {
    const fixture = fixtureForPreset(presetId);
    if (!fixture) {
      setError("Custom prompt has no replay fixture. Switch to Live, or pick a bundled preset.");
      return;
    }
    cancelRef.current = false;
    pauseRef.current = false;
    setPaused(false);
    setPlaying(true);
    resetView(REPLAY_LABEL);
    const order = eventsInReplayOrder(fixture);
    let previous = 0;
    for (const event of order) {
      if (cancelRef.current) break;
      const wait = Math.max(0, event.t - previous);
      previous = event.t;
      await waitWhilePaused(wait);
      if (cancelRef.current) break;
      pushEvent(event);
    }
    setPlaying(false);
  }

  async function waitWhilePaused(ms: number) {
    const started = Date.now();
    while (Date.now() - started < ms) {
      if (cancelRef.current) return;
      if (pauseRef.current) {
        await sleep(80);
        continue;
      }
      await sleep(Math.min(40, ms - (Date.now() - started)));
    }
  }

  async function runLive() {
    const key = currentKey();
    if (!key) {
      setError("Enter an OpenRouter key for live mode. Replay needs no key.");
      return;
    }
    if (preset.id === "custom" && !customPrompt.trim()) {
      setError("Write a custom prompt first.");
      return;
    }
    cancelRef.current = false;
    setPlaying(true);
    resetView(HARNESS_LABEL);
    try {
      const [health, samples] = await Promise.all([fetchHealth(), fetchSamples()]);
      setKernelLabel(health.kernelLabel);
      const result = await runLiveLoop({
        apiKey: key,
        effort,
        preset,
        customPrompt,
        samples,
        kernelLabel: health.kernelLabel,
        kernelKind: health.kernelKind,
        onEvent: pushEvent,
      });
      if (!result.ok) {
        setError(result.failure.message);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Live run failed.");
    } finally {
      setPlaying(false);
    }
  }

  function onHoldKey() {
    holdKey(keyDraft);
    setKeyDraft("");
    setKeyHeld(Boolean(currentKey()));
  }

  function onForgetKey() {
    forgetKey();
    setKeyDraft("");
    setKeyHeld(false);
  }

  return (
    <div className="min-h-svh bg-[#d9e3ec] text-stone-900">
      <header className="border-b border-slate-400 bg-[#cfdbe6] px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">INTELLECT-4 RLM Studio</h1>
              <p className="mt-1 font-mono text-xs text-stone-800">
                cd apps/intellect-4-rlm-studio && bun install && bun run dev
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge>{sourceLabel}</Badge>
              <Badge variant="outline">{HARNESS_LABEL}</Badge>
              <Badge variant="secondary">{kernelLabel}</Badge>
            </div>
          </div>
          <p className="text-sm">
            {CREDIT_LINE}{" "}
            <a className="underline" href={HF_CARD_URL}>
              Hugging Face model card
            </a>
            {" · "}
            <a className="underline" href={BLOG_URL}>
              Prime Intellect blog
            </a>
            {" · "}
            <a className="underline" href={ARXIV_URL}>
              arXiv 2612.35428
            </a>
          </p>
          <p className="text-sm">{UNOFFICIAL_LINE}</p>
          <p className="text-xs text-stone-800">{claimNote}</p>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-4">
        <section className="rounded-xl bg-[#e7eef4] p-4 ring-1 ring-slate-400">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <Label>Mode</Label>
              <ToggleGroup
                type="single"
                value={mode}
                onValueChange={(value) => {
                  if (value === "replay" || value === "live") {
                    setMode(value);
                    resetView(value === "replay" ? REPLAY_LABEL : HARNESS_LABEL);
                  }
                }}
                className="mt-1"
              >
                <ToggleGroupItem value="replay">Replay</ToggleGroupItem>
                <ToggleGroupItem value="live">Live</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div>
              <Label>Reasoning effort</Label>
              <ToggleGroup
                type="single"
                value={effort}
                onValueChange={(value) => {
                  if (isEffort(value)) setEffort(value);
                }}
                className="mt-1"
                aria-label="Reasoning effort"
              >
                {EFFORTS.map((item) => (
                  <ToggleGroupItem key={item} value={item} data-effort={item}>
                    {item}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  if (mode === "replay") void playReplay();
                  else void runLive();
                }}
                disabled={playing}
              >
                {mode === "replay" ? "Play trace" : "Run live"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  pauseRef.current = !pauseRef.current;
                  setPaused(pauseRef.current);
                }}
                disabled={!playing || mode !== "replay"}
              >
                {paused ? "Resume" : "Pause"}
              </Button>
            </div>
          </div>

          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-preset={item.id}
                onClick={() => {
                  setPresetId(item.id);
                  resetView(mode === "replay" ? REPLAY_LABEL : HARNESS_LABEL);
                }}
                className={`rounded-lg p-3 text-left ring-1 ${
                  presetId === item.id ? "bg-[#f4efe6] ring-stone-700" : "bg-[#f7fafc] ring-slate-300"
                }`}
              >
                <div className="font-medium">{item.title}</div>
                <div className="text-xs text-stone-700">{item.blurb}</div>
              </button>
            ))}
          </div>

          {preset.id === "custom" ? (
            <div className="mt-3">
              <Label htmlFor="custom-prompt">Custom prompt</Label>
              <Textarea
                id="custom-prompt"
                value={customPrompt}
                onChange={(event) => setCustomPrompt(event.target.value)}
                className="mt-1 bg-[#f7fafc]"
              />
            </div>
          ) : (
            <p className="mt-3 text-sm text-stone-800">{preset.prompt}</p>
          )}

          {mode === "live" ? (
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onHoldKey();
              }}
            >
              <div>
                <Label htmlFor="openrouter-key">OpenRouter key (memory only)</Label>
                <Input
                  id="openrouter-key"
                  type="password"
                  autoComplete="off"
                  value={keyDraft}
                  onChange={(event) => setKeyDraft(event.target.value)}
                  className="mt-1 w-72 bg-[#f7fafc]"
                />
              </div>
              <Button type="submit">Hold key</Button>
              <Button type="button" variant="outline" onClick={onForgetKey}>
                Forget key
              </Button>
              <span className="text-xs text-stone-700">{keyHeld ? "Key held in memory." : "No key held."}</span>
            </form>
          ) : (
            <p className="mt-3 text-sm text-stone-800">
              Replay needs no key. Effort is sent only in live mode. The replay trace stays the same hand-authored fixture.
            </p>
          )}

          {error ? (
            <div role="alert" className="mt-3 rounded-lg bg-[#f8e8e4] p-3 text-sm ring-1 ring-red-300">
              <p>{error}</p>
              <Button
                className="mt-2"
                variant="outline"
                onClick={() => {
                  setMode("replay");
                  setError(null);
                }}
              >
                Use replay
              </Button>
            </div>
          ) : null}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl bg-[#f3e6d4] p-3 ring-2 ring-amber-700/40">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-950">Model column</h2>
            <ModelPane turns={view.modelTurns} sourceLabel={sourceLabel} />
            <FinalAnswer answer={view.finalAnswer} />
          </div>
          <div className="space-y-4 rounded-xl bg-[#dce8e1] p-3 ring-2 ring-emerald-800/40">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-emerald-950">
              Demo harness column · {HARNESS_LABEL}
            </h2>
            <KernelSteps steps={view.kernelSteps} kernelLabel={mode === "replay" ? KERNEL_LABEL : kernelLabel} />
            <VariableInspector variables={view.variables} />
            <CompactionMeter
              used={view.meterUsed}
              budget={view.meterBudget}
              label={view.meterLabel}
              compactions={view.compactions}
            />
            <SubagentTree tree={view.tree} phase={view.treePhase} />
          </div>
        </section>
      </main>
    </div>
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
