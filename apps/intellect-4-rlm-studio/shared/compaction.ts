import { DEMO_BUDGET_TOKENS } from "./limits.ts";

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export function meterRatio(used: number, budget = DEMO_BUDGET_TOKENS): number {
  if (budget <= 0) return 0;
  return Math.min(1, Math.max(0, used / budget));
}

export function meterPercent(used: number, budget = DEMO_BUDGET_TOKENS): number {
  return Math.round(meterRatio(used, budget) * 100);
}

export function compactedContext(systemPrompt: string, summary: string): string {
  return `${systemPrompt}\n\nHandoff summary:\n${summary}`;
}

export function compactedTokenCount(systemPrompt: string, summary: string): number {
  return estimateTokens(compactedContext(systemPrompt, summary));
}
