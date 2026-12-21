export type TranscriptSpeaker = "caller" | "assistant";

export type TranscriptDelta = {
  speaker: TranscriptSpeaker;
  delta: string;
  start_ms: number;
  end_ms: number;
};

export type TranscriptTurn = {
  id: string;
  speaker: TranscriptSpeaker;
  text: string;
  start_ms: number;
  end_ms: number;
};

const OVERLAP_GAP_MS = 1800;

export function groupTranscriptDeltas(deltas: TranscriptDelta[]): TranscriptTurn[] {
  const turns: TranscriptTurn[] = [];
  for (const delta of deltas) {
    const open = findOpenTurn(turns, delta);
    if (open) {
      open.text += delta.delta;
      open.end_ms = Math.max(open.end_ms, delta.end_ms);
      continue;
    }
    turns.push({
      id: `${delta.speaker}-${delta.start_ms}-${turns.length}`,
      speaker: delta.speaker,
      text: delta.delta,
      start_ms: delta.start_ms,
      end_ms: delta.end_ms,
    });
  }
  return turns;
}

function findOpenTurn(turns: TranscriptTurn[], delta: TranscriptDelta): TranscriptTurn | undefined {
  const last = turns[turns.length - 1];
  if (last && last.speaker === delta.speaker && delta.start_ms - last.end_ms <= OVERLAP_GAP_MS) {
    return last;
  }
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (!turn || turn.speaker !== delta.speaker) continue;
    const interrupted = turns.slice(index + 1).some((later) => later.speaker !== delta.speaker && later.start_ms <= turn.end_ms + 200);
    if (interrupted && delta.start_ms - turn.end_ms <= OVERLAP_GAP_MS) return turn;
    return undefined;
  }
  return undefined;
}

export function speakerLabel(speaker: TranscriptSpeaker): string {
  switch (speaker) {
    case "caller":
      return "Caller";
    case "assistant":
      return "Assistant";
    default: {
      const exhaustive: never = speaker;
      return exhaustive;
    }
  }
}
