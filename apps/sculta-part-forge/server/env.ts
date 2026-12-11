export const DEFAULT_MODEL = "openai/gpt-6-astra";

export type LiveConfig = {
  live: boolean;
  model: string;
};

export function readLive(env: Record<string, string | undefined>): LiveConfig {
  const model = env.AI_GATEWAY_MODEL?.trim() || DEFAULT_MODEL;
  return {
    live: Boolean(env.AI_GATEWAY_API_KEY?.trim()),
    model,
  };
}
