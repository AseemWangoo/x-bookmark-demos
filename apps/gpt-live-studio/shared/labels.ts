export const MODEL_ID = "gpt-live-1.2";
export const BACKEND_MODEL = "gpt-6-luna";
export const LIVE_SESSIONS_URL = "https://api.openai.com/v1/live/sessions";
export const SIMULATED_LABEL = "simulated session (hand-authored)";
export const LIVE_LABEL = "live GPT-Live-1.2";
export const COST_LABEL = "estimated from published pricing";
export const BACKEND_COST_LABEL = "not included";
export const RUN_COMMAND = "cd apps/gpt-live-studio && bun install && bun run dev";
export const DEFAULT_VOICE = "marin";
export const DEFAULT_EAGERNESS = "medium";

export const SPEECH_EAGERNESS = ["low", "medium", "high"] as const;
export type SpeechEagerness = (typeof SPEECH_EAGERNESS)[number];

export const VOICES = [
  { id: "marin", label: "Marin (default)" },
  { id: "aabha", label: "Aabha (Indian English)" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];

export const VIDEO_SOURCES = ["canvas", "screen", "webcam"] as const;
export type VideoSource = (typeof VIDEO_SOURCES)[number];

export type StudioMode = "simulated" | "live";

export function modeLabel(mode: StudioMode): string {
  switch (mode) {
    case "simulated":
      return SIMULATED_LABEL;
    case "live":
      return LIVE_LABEL;
    default: {
      const exhaustive: never = mode;
      return exhaustive;
    }
  }
}

export function isSpeechEagerness(value: string): value is SpeechEagerness {
  return (SPEECH_EAGERNESS as readonly string[]).includes(value);
}

export function isVoiceId(value: string): value is VoiceId {
  return VOICES.some((voice) => voice.id === value);
}
