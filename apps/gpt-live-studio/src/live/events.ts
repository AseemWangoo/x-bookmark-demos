import { extractFunctionCalls, functionCallOutputEvent, responseCreateEvent, runLocalTool } from "../../shared/tools.ts";
import { groupTranscriptDeltas, type TranscriptDelta, type TranscriptTurn } from "../../shared/transcript.ts";
import type { Callout } from "../../shared/simulated.ts";
import { LIVE_LABEL } from "../../shared/labels.ts";

export type LiveEventState = {
  started: boolean;
  sessionId: string | null;
  eagerness: string | null;
  deltas: TranscriptDelta[];
  turns: TranscriptTurn[];
  callouts: Callout[];
  usageSeconds: number | null;
  closed: boolean;
  pendingReplies: unknown[];
};

export function emptyLiveState(): LiveEventState {
  return {
    started: false,
    sessionId: null,
    eagerness: null,
    deltas: [],
    turns: [],
    callouts: [],
    usageSeconds: null,
    closed: false,
    pendingReplies: [],
  };
}

export function applyLiveEvent(state: LiveEventState, raw: unknown): LiveEventState {
  if (!isRecord(raw) || typeof raw.type !== "string") return state;
  const next: LiveEventState = {
    ...state,
    deltas: [...state.deltas],
    callouts: [...state.callouts],
    pendingReplies: [],
  };

  switch (raw.type) {
    case "session.started": {
      next.started = true;
      if (isRecord(raw.session) && typeof raw.session.id === "string") next.sessionId = raw.session.id;
      if (isRecord(raw.session) && typeof raw.session.speech_eagerness === "string") {
        next.eagerness = raw.session.speech_eagerness;
      }
      break;
    }
    case "session.input_transcript.delta": {
      if (typeof raw.delta === "string") {
        next.deltas.push({
          speaker: "caller",
          delta: raw.delta,
          start_ms: numberOr(raw.start_ms, 0),
          end_ms: numberOr(raw.end_ms, 0),
        });
      }
      break;
    }
    case "session.output_transcript.delta": {
      if (typeof raw.delta === "string") {
        next.deltas.push({
          speaker: "assistant",
          delta: raw.delta,
          start_ms: numberOr(raw.start_ms, 0),
          end_ms: numberOr(raw.end_ms, 0),
        });
      }
      break;
    }
    case "session.usage.updated": {
      if (isRecord(raw.usage) && typeof raw.usage.seconds === "number") next.usageSeconds = raw.usage.seconds;
      break;
    }
    case "session.closed": {
      next.closed = true;
      if (isRecord(raw.usage) && typeof raw.usage.seconds === "number") next.usageSeconds = raw.usage.seconds;
      break;
    }
    case "response.event": {
      const calls = extractFunctionCalls(raw);
      for (const call of calls) {
        const result = runLocalTool(call);
        next.callouts.push({
          call_id: call.call_id,
          summary: result.summary,
          pinId: result.pinId,
          label: LIVE_LABEL,
        });
        next.pendingReplies.push(functionCallOutputEvent(call.call_id, result.output, `tool_${call.call_id}`));
      }
      if (calls.length > 0) next.pendingReplies.push(responseCreateEvent(`continue_${calls[0]?.call_id ?? "x"}`));
      break;
    }
    default:
      break;
  }

  next.turns = groupTranscriptDeltas(next.deltas);
  return next;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
