export const GLOBAL_INPUT_PER_MILLION = 1;
export const GLOBAL_OUTPUT_PER_MILLION = 3;
export const US_INPUT_PER_MILLION = 1.1;
export const US_OUTPUT_PER_MILLION = 3.3;

export type RateQuote = {
  kind: "global" | "us";
  inputPerMillion: number;
  outputPerMillion: number;
  assumed: boolean;
  label: string;
};

const GLOBAL_ASSUMED: RateQuote = {
  kind: "global",
  inputPerMillion: GLOBAL_INPUT_PER_MILLION,
  outputPerMillion: GLOBAL_OUTPUT_PER_MILLION,
  assumed: true,
  label:
    "Assumed $1.00 input / $3.00 output per 1M tokens (Bedrock Global CRIS and Morph fp4). Provider was not identified. Reasoning tokens are billed as output.",
};

export function rateForProvider(provider: string | undefined): RateQuote {
  const id = provider?.trim().toLowerCase() ?? "";
  if (!id) return GLOBAL_ASSUMED;
  if (id.includes("amazon-bedrock/us") || id.includes("us.amazon.ergo")) {
    return {
      kind: "us",
      inputPerMillion: US_INPUT_PER_MILLION,
      outputPerMillion: US_OUTPUT_PER_MILLION,
      assumed: false,
      label: `${provider} at the official US Bedrock CRIS rate: $1.10 input / $3.30 output per 1M tokens. Reasoning tokens are billed as output.`,
    };
  }
  if (id.includes("amazon-bedrock/global") || id.includes("morph")) {
    return {
      kind: "global",
      inputPerMillion: GLOBAL_INPUT_PER_MILLION,
      outputPerMillion: GLOBAL_OUTPUT_PER_MILLION,
      assumed: false,
      label: `${provider} at the official $1.00 input / $3.00 output per 1M tokens. Reasoning tokens are billed as output.`,
    };
  }
  return GLOBAL_ASSUMED;
}

/**
 * OpenAI-compatible `completion_tokens` already include reasoning tokens.
 * Add reasoning only when completion is empty and reasoning was reported alone.
 */
export function billedOutputTokens(completionTokens: number, reasoningTokens: number): number {
  if (completionTokens <= 0 && reasoningTokens > 0) return reasoningTokens;
  return Math.max(0, completionTokens);
}

export function costUsd(inputTokens: number, outputTokens: number, rate: RateQuote): number {
  return (inputTokens / 1_000_000) * rate.inputPerMillion + (outputTokens / 1_000_000) * rate.outputPerMillion;
}

export function tokensPerSecond(outputTokens: number, generationMs: number): number | null {
  if (generationMs <= 0 || outputTokens < 0) return null;
  return outputTokens / (generationMs / 1000);
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(6)}`;
}

export function formatTokPerSec(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toFixed(2);
}
