import { BACKEND_COST_LABEL, COST_LABEL, SIMULATED_LABEL } from "./labels.ts";

export const AUDIO_USD_PER_MIN = 0.05;
export const VIDEO_USD_PER_MIN = 0.02;
export const AUDIO_WITH_VIDEO_USD_PER_MIN = 0.07;

export type CostSource = "usage" | "timer";

export type CostInput = {
  usageSeconds: number | null;
  localSeconds: number;
  videoSharedSeconds: number;
  simulated: boolean;
  backendUsd?: number | null;
};

export type CostEstimate = {
  activeSeconds: number;
  videoSharedSeconds: number;
  audioUsd: number;
  videoUsd: number;
  totalUsd: number;
  source: CostSource;
  sourceNote: string;
  pricingLabel: typeof COST_LABEL;
  backendLabel: string;
  simulatedLabel: string | null;
};

export function perSecond(usdPerMinute: number): number {
  return usdPerMinute / 60;
}

export function estimateCost(input: CostInput): CostEstimate {
  const source: CostSource = input.usageSeconds !== null ? "usage" : "timer";
  const activeSeconds = Math.max(0, source === "usage" ? (input.usageSeconds ?? 0) : input.localSeconds);
  const videoSharedSeconds = Math.max(0, Math.min(input.videoSharedSeconds, activeSeconds || input.videoSharedSeconds));
  const audioUsd = activeSeconds * perSecond(AUDIO_USD_PER_MIN);
  const videoUsd = videoSharedSeconds * perSecond(VIDEO_USD_PER_MIN);
  const backendUsd = input.backendUsd;
  return {
    activeSeconds,
    videoSharedSeconds,
    audioUsd,
    videoUsd,
    totalUsd: audioUsd + videoUsd,
    source,
    sourceNote: costSourceNote(source, input.simulated),
    pricingLabel: COST_LABEL,
    backendLabel: backendUsd == null ? BACKEND_COST_LABEL : `$${backendUsd.toFixed(4)} from reported usage`,
    simulatedLabel: input.simulated ? SIMULATED_LABEL : null,
  };
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(4)}`;
}

export function costSourceNote(source: CostSource, simulated: boolean): string {
  if (simulated) {
    return source === "usage"
      ? "seconds from simulated usage events (hand-authored)"
      : "seconds from a simulated local timer (hand-authored)";
  }
  return source === "usage" ? "seconds from session.usage.updated" : "seconds from a local timer";
}
