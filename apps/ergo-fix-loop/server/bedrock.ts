import OpenAI from "openai";

import { BEDROCK_MODEL_ID } from "../shared/types.ts";

export { BEDROCK_MODEL_ID };

export function bedrockBaseURL(region: string): string {
  return `https://bedrock-runtime.${region}.amazonaws.com/openai/v1`;
}

export function createBedrock(apiKey: string, region: string): OpenAI {
  return new OpenAI({ apiKey, baseURL: bedrockBaseURL(region) });
}
