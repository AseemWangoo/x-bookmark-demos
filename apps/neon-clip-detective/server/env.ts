import {
  AUTH_LABEL,
  FREE_TIER_LABEL,
  MODEL_ID,
  RECORDED_BANNER,
  RUN_COMMAND,
  SDK_PIN,
  type ModePayload,
  type ThinkingLevel,
} from "../shared/types.ts";

export function readThinkingLevel(env: Record<string, string | undefined>): ThinkingLevel {
  const raw = env.THINKING_LEVEL?.trim().toLowerCase();
  if (raw === "low" || raw === "medium" || raw === "high") return raw;
  return "high";
}

export function hasApiKey(env: Record<string, string | undefined>): boolean {
  return Boolean(env.GEMINI_API_KEY?.trim());
}

export function modePayload(env: Record<string, string | undefined>): ModePayload {
  return {
    defaultMode: "recorded",
    liveAvailable: hasApiKey(env),
    model: MODEL_ID,
    sdk: SDK_PIN,
    thinkingLevel: readThinkingLevel(env),
    freeTier: false,
    antigravity: false,
    oauth: false,
    demo: env.DEMO === "1",
    run: RUN_COMMAND,
    recordedBanner: RECORDED_BANNER,
    freeTierLabel: FREE_TIER_LABEL,
    authLabel: AUTH_LABEL,
  };
}
