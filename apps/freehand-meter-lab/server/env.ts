export const DEFAULT_MODEL = "openai/gpt-6-astra";
export const SDK_VERSION = "ai@7.1.0";
export const GATEWAY_VERSION = "@ai-sdk/gateway@4.0.162";

export type DeskEnv = {
  apiKey: string | null;
  model: string;
  demo: boolean;
};

export function readEnv(env: Record<string, string | undefined>): DeskEnv {
  const apiKey = env.AI_GATEWAY_API_KEY?.trim() || null;
  const model = env.AI_GATEWAY_MODEL?.trim() || DEFAULT_MODEL;
  return {
    apiKey,
    model,
    demo: env.DEMO === "1",
  };
}
