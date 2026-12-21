import fixtureJson from "../fixtures/simulated-session.json";
import { estimateCost, type CostEstimate } from "./cost.ts";
import { SIMULATED_LABEL } from "./labels.ts";
import { groupTranscriptDeltas, type TranscriptDelta, type TranscriptTurn } from "./transcript.ts";
import { extractFunctionCalls, runLocalTool, type FunctionCall } from "./tools.ts";

type FixtureEvent = {
  atMs: number;
  type: string;
  delta?: string;
  start_ms?: number;
  end_ms?: number;
  call_id?: string;
  sharing?: boolean;
  source?: string;
  usage?: { seconds: number };
  event?: unknown;
  delegation_id?: string;
  session?: unknown;
  target?: string;
  reason?: string;
};

type Fixture = {
  label: string;
  model: string;
  voice: string;
  speech_eagerness: string;
  sessionId: string;
  durationMs: number;
  waveform: number[];
  events: FixtureEvent[];
};

const fixture = fixtureJson as Fixture;

export type Callout = {
  call_id: string;
  summary: string;
  pinId: string | null;
  label: string;
};

export type ReplayState = {
  label: typeof SIMULATED_LABEL;
  elapsedMs: number;
  playing: boolean;
  sharing: boolean;
  source: string;
  usageSeconds: number | null;
  videoSharedSeconds: number;
  deltas: TranscriptDelta[];
  turns: TranscriptTurn[];
  callouts: Callout[];
  waveform: number[];
  cost: CostEstimate;
  closed: boolean;
};

export function simulatedFixture(): Fixture {
  return fixture;
}

export function replayAt(elapsedMs: number): ReplayState {
  const clamped = Math.max(0, Math.min(elapsedMs, fixture.durationMs));
  const deltas: TranscriptDelta[] = [];
  const callouts: Callout[] = [];
  const pending = new Map<string, FunctionCall>();
  let sharing = false;
  let source = "canvas";
  let usageSeconds: number | null = null;
  let videoMs = 0;
  let lastShareAt = 0;
  let closed = false;

  for (const event of fixture.events) {
    if (event.atMs > clamped) break;
    if (sharing) videoMs += event.atMs - lastShareAt;
    lastShareAt = event.atMs;

    if (event.type === "session.input_transcript.delta" && event.delta && event.start_ms != null && event.end_ms != null) {
      deltas.push({
        speaker: "caller",
        delta: event.delta,
        start_ms: event.start_ms,
        end_ms: event.end_ms,
      });
    } else if (event.type === "session.output_transcript.delta" && event.delta && event.start_ms != null && event.end_ms != null) {
      deltas.push({
        speaker: "assistant",
        delta: event.delta,
        start_ms: event.start_ms,
        end_ms: event.end_ms,
      });
    } else if (event.type === "response.event") {
      for (const call of extractFunctionCalls(event)) pending.set(call.call_id, call);
    } else if (event.type === "tool.local" && event.call_id) {
      const call = pending.get(event.call_id);
      if (call) {
        const result = runLocalTool(call);
        callouts.push({
          call_id: call.call_id,
          summary: result.summary,
          pinId: result.pinId,
          label: SIMULATED_LABEL,
        });
      }
    } else if (event.type === "session.usage.updated" && event.usage) {
      usageSeconds = event.usage.seconds;
    } else if (event.type === "session.closed" && event.usage) {
      usageSeconds = event.usage.seconds;
      closed = true;
    } else if (event.type === "share") {
      sharing = Boolean(event.sharing);
      if (event.source) source = event.source;
    }
  }

  if (sharing) videoMs += clamped - lastShareAt;

  return {
    label: SIMULATED_LABEL,
    elapsedMs: clamped,
    playing: clamped > 0 && clamped < fixture.durationMs,
    sharing,
    source,
    usageSeconds,
    videoSharedSeconds: videoMs / 1000,
    deltas,
    turns: groupTranscriptDeltas(deltas),
    callouts,
    waveform: waveformAt(clamped),
    cost: estimateCost({
      usageSeconds,
      localSeconds: clamped / 1000,
      videoSharedSeconds: videoMs / 1000,
      simulated: true,
    }),
    closed,
  };
}

function waveformAt(elapsedMs: number): number[] {
  const samples = fixture.waveform;
  const bars = 24;
  const out: number[] = [];
  const offset = Math.floor(elapsedMs / 80);
  for (let i = 0; i < bars; i += 1) {
    const sample = samples[(offset + i) % samples.length] ?? 0.1;
    const wobble = 0.15 * Math.sin(elapsedMs / 180 + i);
    out.push(Math.max(0.06, Math.min(1, sample + wobble)));
  }
  return out;
}
