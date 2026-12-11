import { generateText } from "ai";

import { extractPipe } from "../shared/extract.ts";
import { PIPE_INSTRUCTIONS } from "./prompt.ts";

export type PipeRequest = {
  model: string;
  description: string;
};

export type PipeClient = (input: PipeRequest) => Promise<string>;

export async function defaultPipeClient(input: PipeRequest): Promise<string> {
  const result = await generateText({
    model: input.model,
    instructions: PIPE_INSTRUCTIONS,
    prompt: input.description,
    maxOutputTokens: 1200,
    temperature: 0,
    maxRetries: 0,
  });
  return extractPipe(result.text);
}
