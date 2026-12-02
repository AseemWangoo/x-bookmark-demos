import {
  BEDROCK_MODEL_ID,
  LICENSE_LINE,
  MIN_MAX_TOKENS,
  MODEL_ID,
  RECORDED_BANNER,
  RUN_LINE,
  SANDBOX_LINE,
  SDK_PIN,
  STEP_CAP,
  type DemoEffort,
  type ModePayload,
} from "../shared/types.ts";
import { FIXTURE_LABEL } from "../shared/fixture.ts";

const SECRET_KEYS = [
  "OPENROUTER_API_KEY",
  "AWS_BEARER_TOKEN_BEDROCK",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ACCESS_KEY_ID",
  "AWS_SESSION_TOKEN",
] as const;

export function hasOpenRouterKey(env: Record<string, string | undefined>): boolean {
  return Boolean(env.OPENROUTER_API_KEY?.trim());
}

export function hasBedrockToken(env: Record<string, string | undefined>): boolean {
  return Boolean(env.AWS_BEARER_TOKEN_BEDROCK?.trim());
}

export function bedrockRegion(env: Record<string, string | undefined>): string {
  return env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim() || "us-east-1";
}

/** The desk never sends `none`, and it never uses `xhigh` or `max` even if the env asks. */
export function readEffort(env: Record<string, string | undefined>): DemoEffort {
  const raw = env.REASONING_EFFORT?.trim().toLowerCase();
  if (raw === "low" || raw === "medium" || raw === "high") return raw;
  return "medium";
}

export function modePayload(env: Record<string, string | undefined>): ModePayload {
  return {
    defaultMode: "recorded",
    liveAvailable: hasOpenRouterKey(env),
    bedrockAvailable: hasBedrockToken(env),
    model: MODEL_ID,
    bedrockModel: BEDROCK_MODEL_ID,
    sdk: SDK_PIN,
    reasoningEffort: "medium",
    maxTokens: MIN_MAX_TOKENS,
    license: LICENSE_LINE,
    banner: RECORDED_BANNER,
    sandbox: SANDBOX_LINE,
    run: RUN_LINE,
    demo: env.DEMO === "1",
    cap: STEP_CAP,
    fixtureLabel: FIXTURE_LABEL,
  };
}

export function scrubSecrets(text: string, env: Record<string, string | undefined>): string {
  let out = text;
  for (const key of SECRET_KEYS) {
    const value = env[key]?.trim();
    if (value && value.length >= 4) out = out.replaceAll(value, "[redacted]");
  }
  return out;
}
