export const MODEL_ID = "amazon/ergo-1.0";
export const BEDROCK_MODEL_ID = "global.amazon.ergo-1.0";
export const SDK_PIN = "openai@7.65.0";
export const STEP_CAP = 5;
export const MIN_MAX_TOKENS = 8192;
export const LICENSE_LINE = "open-weight under the Amazon Ergo Open-Weights License";
export const SANDBOX_LINE =
  "Best-effort isolation only: a Bun subprocess in a unique temp dir, with no inherited secrets and no intended network. Not a VM, seccomp jail, or a guarantee against hostile code.";
export const RECORDED_BANNER = "recorded demo mode";
export const LIVE_BANNER = "live mode";
export const RUN_LINE = "cd apps/ergo-fix-loop && bun install && bun run dev";

export type DeskMode = "recorded" | "live";
export type LiveTarget = "openrouter" | "bedrock";
export type StepStatus = "proposed" | "tests_failed" | "tests_passed";
export type RunStatus = "needs_step" | "passed" | "capped";
export type DemoEffort = "low" | "medium" | "high";

export type Metrics = {
  label: "recorded" | "live";
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  generationMs: number;
  tokensPerSec: number | null;
  costUsd: number;
  rateLabel: string;
  rateAssumed: boolean;
  provider?: string;
};

export type StepView = {
  index: number;
  status: StepStatus;
  explanation: string;
  diff: string;
  testOutput: string;
  metrics: Metrics;
};

export type BaselineView = {
  passed: boolean;
  output: string;
  timedOut: boolean;
};

export type RunView = {
  id: string;
  mode: DeskMode;
  requestedMode: DeskMode;
  target: LiveTarget;
  banner: string;
  fallback?: string;
  model: string;
  source: string;
  tests: string;
  baseline: BaselineView;
  steps: StepView[];
  status: RunStatus;
  cap: number;
};

export type ModePayload = {
  defaultMode: "recorded";
  liveAvailable: boolean;
  bedrockAvailable: boolean;
  model: string;
  bedrockModel: string;
  sdk: string;
  reasoningEffort: "medium";
  maxTokens: number;
  license: string;
  banner: string;
  sandbox: string;
  run: string;
  demo: boolean;
  cap: number;
  fixtureLabel: string;
};

export function statusLabel(status: StepStatus): string {
  switch (status) {
    case "proposed":
      return "proposed";
    case "tests_failed":
      return "tests failed";
    case "tests_passed":
      return "tests passed";
    default: {
      const never: never = status;
      return never;
    }
  }
}
