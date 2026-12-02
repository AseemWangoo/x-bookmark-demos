import OpenAI from "openai";

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export function createOpenRouter(apiKey: string): OpenAI {
  return new OpenAI({ apiKey, baseURL: OPENROUTER_BASE_URL });
}
