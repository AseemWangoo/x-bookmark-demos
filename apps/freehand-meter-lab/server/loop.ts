import { estimateTokens, formatStatusLine } from "../shared/meter.ts";
import type { DeskEvent, Harness, Meter, RunMode } from "../shared/types.ts";
import type { DeskEnv } from "./env.ts";
import { loadTask, TASK_TITLE } from "./fixture.ts";
import { readKnownCost, streamTurn, toModelMessages, type BashInput } from "./gateway.ts";
import { freehandPrompt, heavyPrompt, TASK_TEXT } from "./prompt.ts";
import { HEAVY_TIMEOUT_S, Sandbox } from "./sandbox.ts";
import {
  assistantTextItem,
  assistantToolItem,
  contextTokens,
  createTranscript,
  fileChanged,
  historyRows,
  loadIfEdited,
  pruneCommand,
  toolResultItem,
  userItem,
  writeTranscript,
  type TranscriptItem,
  type TranscriptState,
} from "./transcript.ts";

const RECORDED_PACE_MS = 700;
const LIVE_TURN_CAP = 8;

type ScriptStep =
  | { kind: "bash"; description: string; command: string }
  | { kind: "prune"; description: string; keep: TranscriptItem[] }
  | { kind: "final"; text: string };

type Emit = (event: DeskEvent) => void;

export async function runDesk(options: {
  harness: Harness;
  mode: RunMode;
  env: DeskEnv;
  paceMs?: number;
  signal?: AbortSignal;
  emit: Emit;
}): Promise<void> {
  const paceMs = options.paceMs ?? (options.mode === "recorded" ? RECORDED_PACE_MS : 0);
  if (options.mode === "live" && !options.env.apiKey) {
    options.emit({ type: "error", message: "AI_GATEWAY_API_KEY is not set on the server. Recorded playback stays available." });
    options.emit({ type: "done", passed: false, error: "live mode needs AI_GATEWAY_API_KEY" });
    return;
  }
  const task = loadTask();
  const sandbox = await Sandbox.create({
    "fare.ts": task.source,
    "fare.test.ts": task.tests,
  });
  try {
    options.emit({
      type: "meta",
      harness: options.harness,
      mode: options.mode,
      model: options.mode === "live" ? options.env.model : null,
      recorded: options.mode === "recorded",
    });
    options.emit({ type: "task", source: task.source, tests: task.tests });
    if (options.mode === "recorded") {
      await playRecorded({ harness: options.harness, sandbox, taskFixed: task.fixed, paceMs, signal: options.signal, emit: options.emit });
      return;
    }
    await playLive({
      harness: options.harness,
      sandbox,
      model: options.env.model,
      signal: options.signal,
      emit: options.emit,
    });
  } finally {
    await sandbox.dispose();
  }
}

export function recordedSteps(harness: Harness, fixedSource: string): ScriptStep[] {
  const rewrite = writeSourceCommand(fixedSource);
  const shared: ScriptStep[] = [
    { kind: "bash", description: "Run the fare tests", command: "bun test fare.test.ts" },
    { kind: "bash", description: "Read the fare module", command: "cat fare.ts" },
    { kind: "bash", description: "Read the fare tests", command: "cat fare.test.ts" },
    { kind: "bash", description: "Rewrite the fare module so the tests pass", command: rewrite },
  ];
  switch (harness) {
    case "freehand":
      return [
        ...shared,
        {
          kind: "prune",
          description: "Drop the earlier file dumps from the transcript",
          keep: [
            userItem(TASK_TEXT),
            assistantTextItem("The fare tests fail because the base fare is missing, the night fee applies only past 5 km, and the total is rounded down."),
            assistantTextItem("fare.ts was rewritten to charge the base fare, always add the night fee, and round up."),
          ],
        },
        { kind: "bash", description: "Re-run the fare tests", command: "bun test fare.test.ts" },
        { kind: "final", text: "fare.ts now charges the base fare, adds the night fee on every night trip, and rounds up. fare.test.ts passes." },
      ];
    case "heavy":
      return [
        { kind: "bash", description: "List the workdir", command: "ls" },
        ...shared,
        { kind: "bash", description: "Re-run the fare tests", command: "bun test fare.test.ts" },
        { kind: "bash", description: "Read the rewritten fare module", command: "cat fare.ts" },
        { kind: "final", text: "Followed the heavy preset workflow. fare.ts charges the base fare, always adds the night fee, and rounds up. fare.test.ts passes. The transcript was not pruned." },
      ];
    default: {
      const unreachable: never = harness;
      return unreachable;
    }
  }
}

function writeSourceCommand(source: string): string {
  const b64 = Buffer.from(source, "utf8").toString("base64");
  return `bun -e 'await Bun.write("fare.ts", Buffer.from(${JSON.stringify(b64)}, "base64"))'`;
}

async function playRecorded(options: {
  harness: Harness;
  sandbox: Sandbox;
  taskFixed: string;
  paceMs: number;
  signal?: AbortSignal;
  emit: Emit;
}): Promise<void> {
  const state = createTranscript([userItem(TASK_TEXT)]);
  writeTranscript(options.sandbox.directory, state);
  const book = new MeterBook(options.harness, true);
  let shown = 0;
  let passed = false;
  const publish = (note: string | null) => {
    const count = state.items.length;
    options.emit({
      type: "transcript",
      count,
      previousCount: shown,
      tokens: contextTokens(state),
      shrunk: count < shown,
      note,
      rows: historyRows(state.items),
    });
    shown = count;
  };
  publish(null);
  options.emit({ type: "meter", meter: book.snapshot(contextTokens(state)) });

  for (const step of recordedSteps(options.harness, options.taskFixed)) {
    if (options.signal?.aborted) {
      options.emit({ type: "error", message: "cancelled" });
      options.emit({ type: "done", passed: false, error: "cancelled" });
      return;
    }
    if (step.kind === "final") {
      state.items.push(assistantTextItem(step.text));
      book.addRecorded(contextTokens(state), estimateTokens(step.text));
      const meter = book.snapshot(contextTokens(state));
      state.items.push(userItem(meter.statusLine));
      writeTranscript(options.sandbox.directory, state);
      options.emit({ type: "assistant", text: step.text });
      publish(null);
      options.emit({ type: "meter", meter });
      await pace(options.paceMs, options.signal);
      continue;
    }
    const command = step.kind === "prune" ? pruneCommand(step.keep) : step.command;
    options.emit({ type: "description", description: step.description, command });
    await pace(options.paceMs, options.signal);
    const callId = `call_${state.items.length}`;
    state.items.push(assistantToolItem(callId, { command, description: step.description, timeout_s: options.harness === "heavy" ? HEAVY_TIMEOUT_S : undefined }));
    const result = await options.sandbox.exec(command, {
      timeoutS: 15,
      fixedTimeoutS: options.harness === "heavy" ? HEAVY_TIMEOUT_S : undefined,
      signal: options.signal,
    });
    let note: string | null = null;
    if (options.harness === "freehand") {
      note = loadIfEdited(options.sandbox.directory, state).note;
    } else if (fileChanged(options.sandbox.directory, state)) {
      note = "[harness] heavy preset ignored a transcript edit; history only grows.";
      state.notes.push(note);
    }
    const output = result.output || `(exit ${result.exitCode ?? "none"})`;
    state.items.push(toolResultItem(callId, output));
    if (command.startsWith("bun test") && result.exitCode === 0 && !result.timedOut && !result.blocked) passed = true;
    if (command.startsWith("bun test") && result.exitCode !== 0) passed = false;
    book.addRecorded(contextTokens(state), estimateTokens(step.description));
    const meter = book.snapshot(contextTokens(state));
    state.items.push(userItem(meter.statusLine));
    writeTranscript(options.sandbox.directory, state);
    options.emit({
      type: "command",
      description: step.description,
      command,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      blocked: result.blocked,
      output,
    });
    publish(note);
    options.emit({ type: "meter", meter });
    await pace(options.paceMs, options.signal);
  }

  const finalSource = await options.sandbox.readFile("fare.ts");
  const fixed = finalSource === options.taskFixed;
  options.emit({
    type: "done",
    passed: passed && fixed,
    error: passed && fixed ? null : "recorded run did not leave fare.ts passing the fixture tests",
  });
}

async function playLive(options: {
  harness: Harness;
  sandbox: Sandbox;
  model: string;
  signal?: AbortSignal;
  emit: Emit;
}): Promise<void> {
  const state = createTranscript([userItem(TASK_TEXT)]);
  writeTranscript(options.sandbox.directory, state);
  const book = new MeterBook(options.harness, false);
  let shown = 0;
  let passed = false;
  const rollback: { current: { items: TranscriptItem[]; sha: string; savedLen: number } | null } = { current: null };
  let adoptedThisTurn = false;
  const system = options.harness === "freehand" ? freehandPrompt(`${options.sandbox.directory}/transcript.json`) : heavyPrompt();

  const publish = (note: string | null) => {
    const count = state.items.length;
    options.emit({
      type: "transcript",
      count,
      previousCount: shown,
      tokens: contextTokens(state),
      shrunk: count < shown,
      note,
      rows: historyRows(state.items),
    });
    shown = count;
  };
  publish(null);

  for (let turn = 0; turn < LIVE_TURN_CAP; turn += 1) {
    if (options.signal?.aborted) {
      options.emit({ type: "error", message: "cancelled" });
      options.emit({ type: "done", passed: false, error: "cancelled" });
      return;
    }
    const sentItems = state.items.map((item) => structuredClone(item));
    const sentSha = state.sha;
    const sentLen = state.savedLen;
    let toolCalls = 0;
    let streamed = "";
    try {
      const turnResult = await streamTurn({
        model: options.model,
        system,
        messages: toModelMessages(state.items),
        abortSignal: options.signal,
        onText: (delta) => {
          streamed += delta;
        },
        onBash: (input, toolCallId) =>
          runLiveBash(
            {
              ...options,
              state,
              publish,
              setRollback: (next) => {
                if (!rollback.current) rollback.current = next;
                adoptedThisTurn = true;
              },
            },
            input,
            toolCallId,
            (ok) => {
              passed = ok;
            },
          ),
      });
      toolCalls = turnResult.toolCalls;
      if (!adoptedThisTurn) rollback.current = null;
      adoptedThisTurn = false;
      book.addLive(turnResult.usage, turnResult.providerMetadata, contextTokens(state));
      const text = (turnResult.text || streamed).trim();
      if (text) {
        state.items.push(assistantTextItem(text));
        options.emit({ type: "assistant", text });
      }
      const context = turnResult.usage.inputTokens ?? contextTokens(state);
      const meter = book.snapshot(context);
      state.items.push(userItem(meter.statusLine));
      writeTranscript(options.sandbox.directory, state);
      publish(null);
      options.emit({ type: "meter", meter });
      if (toolCalls === 0) {
        options.emit({ type: "done", passed, error: passed ? null : "live run finished before fare.test.ts passed" });
        return;
      }
    } catch (error) {
      if (rollback.current) {
        state.items = rollback.current.items;
        state.sha = rollback.current.sha;
        state.savedLen = rollback.current.savedLen;
        writeTranscript(options.sandbox.directory, state);
        publish("[harness] the edited transcript was reverted because the model request failed.");
      } else {
        state.items = sentItems;
        state.sha = sentSha;
        state.savedLen = sentLen;
      }
      const message = error instanceof Error ? error.message : "live model request failed";
      options.emit({ type: "error", message });
      options.emit({ type: "done", passed: false, error: message });
      return;
    }
  }
  options.emit({ type: "error", message: `stopped after ${LIVE_TURN_CAP} turns` });
  options.emit({ type: "done", passed, error: passed ? null : `stopped after ${LIVE_TURN_CAP} turns` });
}

async function runLiveBash(
  options: {
    harness: Harness;
    sandbox: Sandbox;
    signal?: AbortSignal;
    emit: Emit;
    state: TranscriptState;
    publish: (note: string | null) => void;
    setRollback: (next: { items: TranscriptItem[]; sha: string; savedLen: number } | null) => void;
  },
  input: BashInput,
  toolCallId: string,
  markPassed: (passed: boolean) => void,
): Promise<string> {
  options.emit({ type: "description", description: input.description, command: input.command });
  const before = {
    items: options.state.items.map((item) => structuredClone(item)),
    sha: options.state.sha,
    savedLen: options.state.savedLen,
  };
  options.state.items.push(assistantToolItem(toolCallId, { command: input.command, description: input.description, timeout_s: input.timeout_s }));
  const result = await options.sandbox.exec(input.command, {
    timeoutS: input.timeout_s,
    fixedTimeoutS: options.harness === "heavy" ? HEAVY_TIMEOUT_S : undefined,
    signal: options.signal,
  });
  let note: string | null = null;
  if (options.harness === "freehand") {
    const edit = loadIfEdited(options.sandbox.directory, options.state);
    note = edit.note;
    if (edit.adopted) options.setRollback(before);
  } else if (fileChanged(options.sandbox.directory, options.state)) {
    note = "[harness] heavy preset ignored a transcript edit; history only grows.";
    options.state.notes.push(note);
  }
  const output = result.output || `(exit ${result.exitCode ?? "none"})`;
  options.state.items.push(toolResultItem(toolCallId, output));
  if (input.command.includes("bun test") && result.exitCode === 0 && !result.timedOut && !result.blocked) markPassed(true);
  if (input.command.includes("bun test") && result.exitCode !== 0) markPassed(false);
  options.emit({
    type: "command",
    description: input.description,
    command: input.command,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    blocked: result.blocked,
    output,
  });
  options.publish(note);
  return output;
}

class MeterBook {
  turn = 0;
  inputTokens = 0;
  outputTokens = 0;
  cachedTokens: number | null = null;
  costUsd: number | null = null;
  costKnown = false;
  private readonly started = performance.now();
  private readonly harness: Harness;
  private readonly recorded: boolean;

  constructor(harness: Harness, recorded: boolean) {
    this.harness = harness;
    this.recorded = recorded;
  }

  addRecorded(context: number, output: number): void {
    this.turn += 1;
    this.inputTokens += context;
    this.outputTokens += output;
  }

  addLive(usage: { inputTokens: number | undefined; outputTokens: number | undefined; inputTokenDetails: { cacheReadTokens: number | undefined }; raw?: unknown }, metadata: unknown, fallbackContext: number): void {
    this.turn += 1;
    this.inputTokens += usage.inputTokens ?? fallbackContext;
    this.outputTokens += usage.outputTokens ?? 0;
    if (typeof usage.inputTokenDetails.cacheReadTokens === "number") {
      this.cachedTokens = (this.cachedTokens ?? 0) + usage.inputTokenDetails.cacheReadTokens;
    }
    const cost = readKnownCost(usage.raw, metadata);
    if (cost !== null) {
      this.costUsd = (this.costUsd ?? 0) + cost;
      this.costKnown = true;
    }
  }

  snapshot(context: number): Meter {
    const elapsedMs = Math.round(performance.now() - this.started);
    const partial = {
      turn: this.turn,
      contextTokens: context,
      inputTokens: this.inputTokens,
      outputTokens: this.outputTokens,
      cachedTokens: this.cachedTokens,
      costUsd: this.costUsd,
      costKnown: this.costKnown,
      elapsedMs,
    };
    return {
      harness: this.harness,
      recorded: this.recorded,
      ...partial,
      statusLine: formatStatusLine(partial),
    };
  }
}

export const deskTitle = TASK_TITLE;

async function pace(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
