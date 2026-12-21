import { LIVE_LABEL, SIMULATED_LABEL, type StudioMode } from "./labels.ts";

export type StudioPhase = "simulated" | "connecting" | "live";

export type StudioPresentation = {
  phase: StudioPhase;
  mode: StudioMode;
  label: typeof SIMULATED_LABEL | typeof LIVE_LABEL;
  liveSessionActive: boolean;
  showLiveCostTimer: boolean;
  showEndLive: boolean;
  error: string | null;
  offerSimulated: boolean;
};

export function presentStudio(input: {
  phase: StudioPhase;
  liveError: string | null;
}): StudioPresentation {
  const liveSessionActive = input.phase === "live";
  return {
    phase: input.phase,
    mode: liveSessionActive ? "live" : "simulated",
    label: liveSessionActive ? LIVE_LABEL : SIMULATED_LABEL,
    liveSessionActive,
    showLiveCostTimer: liveSessionActive,
    showEndLive: liveSessionActive,
    error: input.liveError,
    offerSimulated: Boolean(input.liveError),
  };
}

export function afterLiveFailure(error: string): StudioPresentation {
  return presentStudio({ phase: "simulated", liveError: error });
}

export function afterLiveStarted(): StudioPresentation {
  return presentStudio({ phase: "live", liveError: null });
}
