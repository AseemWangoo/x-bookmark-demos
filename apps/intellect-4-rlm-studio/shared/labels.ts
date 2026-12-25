export const MODEL_ID = "prime-intellect/intellect-4";
export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export const REPLAY_LABEL = "replay fixture (hand-authored)";
export const LIVE_LABEL = "live INTELLECT-4 via OpenRouter";
export const LIVE_PENDING_LABEL = "Live mode (no output yet)";
export const HARNESS_LABEL = "demo harness (not Prime Agent)";
export const KERNEL_LABEL = "local Python kernel";
export const SIMULATED_KERNEL_LABEL = "simulated kernel (JavaScript)";
export const DEMO_BUDGET_LABEL = "demo budget";
export const USAGE_LIVE_LABEL = "from OpenRouter usage";
export const USAGE_REPLAY_LABEL = "replay fixture (hand-authored)";
export const CREDIT_LINE = "INTELLECT-4 weights by Prime Intellect, MIT License.";
export const UNOFFICIAL_LINE = "Unofficial demo, not affiliated with Prime Intellect.";
export const CLAIM_TAG = "Prime Intellect claim (Prime Agent harness)";
export const SAMPLE_LICENSE = "Generated for this demo, CC0";

export const HF_CARD_URL = "https://huggingface.co/PrimeIntellect/INTELLECT-4";
export const BLOG_URL = "https://www.primeintellect.ai/blog/intellect-4";
export const ARXIV_URL = "https://arxiv.org/abs/2612.35428";

export const EFFORTS = ["low", "high", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
export const DEFAULT_EFFORT: Effort = "max";

export function isEffort(value: string): value is Effort {
  return (EFFORTS as readonly string[]).includes(value);
}
