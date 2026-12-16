import { INPUT_USD_PER_MILLION } from "./labels.ts";

export type CostBreakdown = {
  inputCostUsd: number;
  outputCostUsd: 0;
  totalCostUsd: number;
};

/** Paid-tier estimate. Output is $0 because Decision 2 bills no output tokens. */
export function paidTierCost(totalInputTokens: number, _totalOutputTokens = 0): CostBreakdown {
  const inputCostUsd = (totalInputTokens * INPUT_USD_PER_MILLION) / 1_000_000;
  return {
    inputCostUsd,
    outputCostUsd: 0,
    totalCostUsd: inputCostUsd,
  };
}
