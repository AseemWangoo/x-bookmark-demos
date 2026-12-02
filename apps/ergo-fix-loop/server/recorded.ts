import { costUsd, rateForProvider, tokensPerSecond } from "../shared/cost.ts";
import { RECORDED_STEPS, type RecordedStep } from "../shared/fixture.ts";
import type { Metrics } from "../shared/types.ts";

export { RECORDED_STEPS };

/** Fixture token counts and wall times. The label is recorded, never a live measurement. */
export function recordedMetrics(spec: RecordedStep): Metrics {
  const rate = rateForProvider(undefined);
  return {
    label: "recorded",
    inputTokens: spec.inputTokens,
    outputTokens: spec.outputTokens,
    reasoningTokens: spec.reasoningTokens,
    generationMs: spec.generationMs,
    tokensPerSec: tokensPerSecond(spec.outputTokens, spec.generationMs),
    costUsd: costUsd(spec.inputTokens, spec.outputTokens, rate),
    rateLabel: rate.label,
    rateAssumed: true,
  };
}
