import { useMemo, useState } from "react";

import { CostPanel } from "./CostPanel.tsx";
import { QuestionBuilder } from "./QuestionBuilder.tsx";
import { Timeline, type Highlight } from "./Timeline.tsx";
import { VerdictList } from "./VerdictList.tsx";
import { Badge } from "./components/ui/badge.tsx";
import { Button } from "./components/ui/button.tsx";
import { Input } from "./components/ui/input.tsx";
import { Textarea } from "./components/ui/textarea.tsx";
import { forgetKey, holdKey } from "./lib/key.ts";
import { LIVE_LABEL, MEASURED_LATENCY, PRIMARY_MODEL, RECORDED_LABEL } from "./lib/labels.ts";
import { defaultDrafts, validateQuestions, type DraftQuestion } from "./lib/questions.ts";
import { callDecisions } from "./lib/raven.ts";
import { SAMPLE_RUNS, gradeRecorded, sampleById, type RecordedGrade } from "./lib/recorded.ts";
import { detectFormat, formatLabel, parseTrajectoryText, timelineFromState, type TrajectoryFormat } from "./lib/trajectory.ts";
import { buildVerdicts, type EvidenceChip, type VerdictView } from "./lib/verdicts.ts";

type Mode = "recorded" | "live";

type GradeView =
  | (RecordedGrade & { kind: "fixture" })
  | (RecordedGrade & { kind: "pasted" })
  | {
      kind: "live";
      provenance: typeof LIVE_LABEL;
      latencyMs: number;
      modelUsed: string;
      fellBack: boolean;
      usage?: { input_tokens?: number; output_tokens?: number; cost?: number };
      verdicts: VerdictView[];
    }
  | { kind: "error"; status: number | "network"; message: string };

type Active =
  | { kind: "sample"; id: string; state: unknown; format: TrajectoryFormat }
  | { kind: "paste"; state: unknown; format: TrajectoryFormat };

export default function App() {
  const [mode, setMode] = useState<Mode>("recorded");
  const [apiKey, setApiKey] = useState("");
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [usingPaste, setUsingPaste] = useState(false);
  const [drafts, setDrafts] = useState<DraftQuestion[]>(defaultDrafts);
  const [grade, setGrade] = useState<GradeView | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [busy, setBusy] = useState(false);

  const paste = useMemo(() => (pasteText.trim() ? parseTrajectoryText(pasteText) : null), [pasteText]);
  const questions = useMemo(() => validateQuestions(Object.fromEntries(drafts.map((draft) => [draft.id, draft.question]))), [drafts]);

  const active: Active | null = useMemo(() => {
    if (usingPaste && paste?.ok) return { kind: "paste", state: paste.state, format: paste.format };
    if (sampleId) {
      const run = sampleById(sampleId);
      if (!run) return null;
      const detected = detectFormat(run.messages);
      if (!detected.ok) return null;
      return { kind: "sample", id: run.id, state: run.messages, format: detected.format };
    }
    return null;
  }, [usingPaste, paste, sampleId]);

  const items = useMemo(() => (active ? timelineFromState(active.state) : []), [active]);

  function selectSample(id: string) {
    setSampleId(id);
    setUsingPaste(false);
    setGrade(null);
    setHighlight(null);
  }

  function usePaste() {
    if (!paste?.ok) return;
    setUsingPaste(true);
    setSampleId(null);
    setGrade(null);
    setHighlight(null);
  }

  function onChip(chip: EvidenceChip) {
    setHighlight({ id: chip.itemId, text: chip.text, start: chip.start, end: chip.end, nonce: Date.now() });
  }

  async function gradeRun() {
    if (!questions.ok) return;
    if (!active) return;
    setBusy(true);
    setHighlight(null);
    try {
      if (mode === "recorded") {
        setGrade(gradeRecorded(active.kind === "sample" ? active.id : null, questions.questions));
        return;
      }
      const key = apiKey.trim();
      if (!key) {
        setGrade({ kind: "error", status: "network", message: "Enter an OpenRouter key to grade live. Recorded mode needs no key." });
        return;
      }
      const live = await callDecisions({ apiKey: key, state: active.state, questions: questions.questions });
      if (!live.ok) {
        setGrade({ kind: "error", status: live.status, message: live.message });
        return;
      }
      setGrade({
        kind: "live",
        provenance: LIVE_LABEL,
        latencyMs: live.latencyMs,
        modelUsed: live.modelUsed,
        fellBack: live.fellBack,
        usage: live.body.usage,
        verdicts: buildVerdicts(questions.questions, live.body.answers, timelineFromState(active.state), LIVE_LABEL),
      });
    } finally {
      setBusy(false);
    }
  }

  const selected = SAMPLE_RUNS.find((run) => run.id === sampleId);

  return (
    <div className="bench">
      <header className="bench-header">
        <div>
          <p className="bench-kicker">Trajectory model</p>
          <h1 className="bench-title">Raven Trajectory Eval</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Grade a run with yes/no, choice, and rubric questions. Evidence chips jump to the cited turn or tool call.
          </p>
          <p className="bench-command mt-1">cd apps/raven-trajectory-eval && bun install && bun run dev</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="mode-switch" role="tablist" aria-label="Mode">
            <Button type="button" role="tab" size="sm" variant={mode === "recorded" ? "default" : "ghost"} aria-selected={mode === "recorded"} onClick={() => setMode("recorded")}>
              Recorded
            </Button>
            <Button type="button" role="tab" size="sm" variant={mode === "live" ? "default" : "ghost"} aria-selected={mode === "live"} onClick={() => setMode("live")}>
              Live
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" data-mode-banner>
            {mode === "recorded" ? "Recorded mode · no key" : "Live mode · key stays in memory"} · model {PRIMARY_MODEL}
          </p>
          {mode === "live" ? (
            <div className="flex w-80 gap-1">
              <Input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                aria-label="OpenRouter API key"
                placeholder="OpenRouter key, memory only"
                onChange={(event) => {
                  setApiKey(event.target.value);
                  holdKey(event.target.value);
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setApiKey("");
                  forgetKey();
                }}
              >
                Forget key
              </Button>
            </div>
          ) : null}
        </div>
      </header>
      <div className="bench-body">
        <section className="pane flex flex-col gap-3" aria-label="Runs">
          <div>
            <h2 className="text-sm font-medium">Sample runs</h2>
            <ul className="mt-2 flex flex-col gap-1.5">
              {SAMPLE_RUNS.map((run) => (
                <li key={run.id}>
                  <button
                    type="button"
                    className="run-button"
                    data-run={run.id}
                    aria-pressed={sampleId === run.id && !usingPaste}
                    onClick={() => selectSample(run.id)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{run.title}</span>
                      <span className={run.kind === "fail" ? "kind-fail text-xs" : "kind-control text-xs"}>{run.kind === "fail" ? "fails" : "control"}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{run.summary}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-medium">Paste a trajectory</h2>
            <Textarea
              className="mt-2 mono"
              value={pasteText}
              aria-label="Paste trajectory JSON"
              placeholder='Chat Completions messages, or a LangSmith, Responses, Anthropic, or ATIF trajectory'
              onChange={(event) => {
                setPasteText(event.target.value);
                setUsingPaste(false);
              }}
            />
            {paste && !paste.ok ? <p className="mt-1 text-xs text-destructive">{paste.error}</p> : null}
            {paste?.ok ? <p className="mt-1 text-xs text-muted-foreground">Detected {formatLabel(paste.format)}.</p> : null}
            <Button type="button" className="mt-2" variant="outline" size="sm" disabled={!paste?.ok} onClick={usePaste}>
              Use pasted trajectory
            </Button>
          </div>
        </section>
        <section className="pane pane-fill" aria-label="Timeline">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">{usingPaste ? "Pasted trajectory" : selected ? selected.title : "Timeline"}</h2>
            {active ? <Badge variant="outline">{formatLabel(active.format)}</Badge> : null}
          </div>
          <div className="scroll-pane">
            <Timeline
              items={items}
              highlight={highlight}
              empty="Pick a failing run or paste a trajectory. Turns and tool calls show up here, numbered."
            />
          </div>
        </section>
        <section className="pane pane-fill" aria-label="Grading">
          <div className="max-h-[46%] overflow-auto">
            <QuestionBuilder drafts={drafts} onChange={setDrafts} />
            {!questions.ok ? <p className="mt-2 text-xs text-destructive">{questions.error}</p> : null}
          </div>
          <Button type="button" disabled={!questions.ok || !active || busy} onClick={() => void gradeRun()}>
            {busy ? "Grading…" : "Grade trajectory"}
          </Button>
          <div className="scroll-pane">
            <GradeReadout grade={grade} onRecorded={() => setMode("recorded")} onChip={onChip} />
          </div>
        </section>
      </div>
      <CostPanel />
    </div>
  );
}

function GradeReadout({
  grade,
  onRecorded,
  onChip,
}: {
  grade: GradeView | null;
  onRecorded: () => void;
  onChip: (chip: EvidenceChip) => void;
}) {
  if (!grade) return <p className="text-xs text-muted-foreground">Recorded mode replays hand-authored fixtures. A pasted run has none.</p>;
  if (grade.kind === "pasted") {
    return (
      <p data-grade="pasted" className="text-sm">
        {grade.message}
      </p>
    );
  }
  if (grade.kind === "error") {
    return (
      <div data-grade="error" role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-2.5 py-2">
        <p className="text-sm">{grade.message}</p>
        <Button type="button" className="mt-2" variant="outline" size="sm" onClick={onRecorded}>
          Use recorded mode
        </Button>
      </div>
    );
  }
  if (grade.kind === "fixture") {
    return (
      <div data-grade="fixture" className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {grade.latencyMs} ms · {RECORDED_LABEL}
        </p>
        <p className="text-xs text-muted-foreground">
          {grade.usage.input_tokens} in / {grade.usage.output_tokens} out · {RECORDED_LABEL}
        </p>
        <VerdictList verdicts={grade.verdicts} onChip={onChip} />
      </div>
    );
  }
  return (
    <div data-grade="live" className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        {grade.latencyMs} ms · {MEASURED_LATENCY}
      </p>
      <p className="text-xs text-muted-foreground">
        {LIVE_LABEL}
        {grade.fellBack ? ` · fallback model ${grade.modelUsed}` : ` · ${grade.modelUsed}`}
      </p>
      {grade.usage?.cost !== undefined ? <p className="text-xs text-muted-foreground">usage cost {grade.usage.cost} · reported by OpenRouter</p> : null}
      <VerdictList verdicts={grade.verdicts} onChip={onChip} />
    </div>
  );
}
