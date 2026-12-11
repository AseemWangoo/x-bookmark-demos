import type { Meter, ProviderId, ReasoningSetting } from "./types.ts";

const CHARS_PER_TOKEN = 4;

export type LiveMeterInput = {
  startedAtMs: number;
  firstContentAtMs: number | null;
  finishedAtMs: number;
  outputTokens: number | null;
  streamedChars: number;
  counter: "completion_tokens" | "eval_count" | null;
  reasoning: ReasoningSetting;
  provider: ProviderId;
  model: string;
};

function roundRate(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Time to first token is the wall clock from request start to the first content
 * token. Tokens/sec uses the provider's reported completion count divided by the
 * wall-clock generation window after that token. A missing counter is an estimate.
 */
export function measureLiveMeter(input: LiveMeterInput): Meter {
  const elapsedMs = Math.max(0, input.finishedAtMs - input.startedAtMs);
  const ttftMs =
    input.firstContentAtMs === null ? null : Math.max(0, input.firstContentAtMs - input.startedAtMs);
  const generationMs =
    input.firstContentAtMs === null ? 0 : Math.max(0, input.finishedAtMs - input.firstContentAtMs);
  const base = {
    ttftMs,
    elapsedMs,
    reasoning: input.reasoning,
    provider: input.provider,
    model: input.model,
  };

  if (input.outputTokens !== null && input.counter !== null && generationMs > 0) {
    return {
      ...base,
      tokensPerSec: roundRate((input.outputTokens * 1000) / generationMs),
      outputTokens: input.outputTokens,
      source: "usage",
      counter: input.counter,
    };
  }

  if (generationMs > 0 && input.streamedChars > 0) {
    const estimated = Math.max(1, Math.round(input.streamedChars / CHARS_PER_TOKEN));
    return {
      ...base,
      tokensPerSec: roundRate((estimated * 1000) / generationMs),
      outputTokens: null,
      source: "estimate",
      counter: "char/4 estimate",
    };
  }

  return {
    ...base,
    tokensPerSec: null,
    outputTokens: input.outputTokens,
    source: "estimate",
    counter: input.outputTokens === null ? "missing usage" : "generation window was 0ms",
  };
}
