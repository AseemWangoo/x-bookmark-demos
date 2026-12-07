import type { Meter } from "./types.ts";

export function estimateTokens(value: unknown): number {
  const bytes = JSON.stringify(value).length;
  return Math.max(1, Math.ceil(bytes / 4));
}

export function formatStatusLine(meter: Pick<Meter, "turn" | "contextTokens" | "inputTokens" | "outputTokens" | "cachedTokens" | "costUsd" | "costKnown" | "elapsedMs">): string {
  const cached = meter.cachedTokens === null ? "n/a" : meter.cachedTokens.toLocaleString("en-US");
  const cost = meter.costKnown && meter.costUsd !== null ? ` | $${meter.costUsd.toFixed(2)}` : "";
  const minutes = (meter.elapsedMs / 60_000).toFixed(1);
  return `[harness] turn ${meter.turn} | context ${meter.contextTokens.toLocaleString("en-US")} tokens | total in ${meter.inputTokens.toLocaleString("en-US")} (cached ${cached}) out ${meter.outputTokens.toLocaleString("en-US")}${cost} | ${minutes} min elapsed`;
}

export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  return `${(seconds / 60).toFixed(1)} min`;
}

export function formatTokens(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatCost(meter: Pick<Meter, "costKnown" | "costUsd" | "recorded">): string {
  if (!meter.costKnown || meter.costUsd === null) return "unknown";
  const amount = `$${meter.costUsd.toFixed(4)}`;
  return meter.recorded ? `${amount} recorded` : amount;
}
