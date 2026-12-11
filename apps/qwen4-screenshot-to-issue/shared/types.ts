export const OLLAMA_MODEL = "qwen4:35b-a3b";
export const OPENROUTER_MODEL = "qwen/qwen4-35b-a3b";
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export const RUN_COMMAND = "cd apps/qwen4-screenshot-to-issue && bun install && bun run dev";

export const PUBLISHER_CLAIMS =
  "Publisher claims, not measured here: Apache 2.0, 35B total / 3B active, 1M context, vision.";

export type RunMode = "recorded" | "live";
export type ProviderId = "ollama" | "openrouter";
export type EvidenceSource = "image" | "clip";
export type ReasoningSetting = "low" | "off";
export type MeterSource = "recorded" | "usage" | "estimate";

export type IssueDraft = {
  title: string;
  steps: string[];
  expected: string;
  actual: string;
  labels: string[];
};

export type Meter = {
  ttftMs: number | null;
  tokensPerSec: number | null;
  elapsedMs: number;
  outputTokens: number | null;
  source: MeterSource;
  counter: string;
  reasoning: ReasoningSetting;
  provider: ProviderId | "recorded";
  model: string;
};

export type FixtureCard = {
  id: string;
  label: string;
  kind: EvidenceSource;
  /** Path under /fixtures/, for example screenshots/checkout-overlap.png */
  media: string;
  alt: string;
};

export type StatusPayload = {
  defaultMode: "recorded";
  reasoning: "low";
  command: string;
  claims: string;
  ollama: { model: typeof OLLAMA_MODEL; host: string; reachable: boolean };
  openrouter: { model: typeof OPENROUTER_MODEL; configured: boolean };
  fixtures: FixtureCard[];
};

export type ServerEvent =
  | {
      type: "meta";
      mode: RunMode;
      provider: ProviderId | "recorded";
      model: string;
      reasoning: ReasoningSetting;
      fallback: string | null;
      fixtureId: string | null;
      source: EvidenceSource;
    }
  | { type: "delta"; text: string }
  | { type: "draft"; draft: IssueDraft; parsed: boolean }
  | { type: "meter"; meter: Meter }
  | { type: "notice"; message: string }
  | { type: "error"; message: string }
  | { type: "done" };

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}
