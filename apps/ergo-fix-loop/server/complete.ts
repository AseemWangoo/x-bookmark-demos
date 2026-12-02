import type OpenAI from "openai";

import { billedOutputTokens } from "../shared/cost.ts";
import { BEDROCK_MODEL_ID, MIN_MAX_TOKENS, MODEL_ID, type DemoEffort, type LiveTarget } from "../shared/types.ts";
import { createBedrock } from "./bedrock.ts";
import { bedrockRegion } from "./env.ts";
import { createOpenRouter } from "./openrouter.ts";

export type CompletionRequest = {
  target: LiveTarget;
  effort: DemoEffort;
  maxTokens: number;
  messages: { role: "system" | "user"; content: string }[];
};

export type CompletionResult = {
  content: string;
  reasoningText: string;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  generationMs: number;
  provider?: string;
};

export type ChatCompletionsLike = {
  create: (body: Record<string, unknown>) => Promise<AsyncIterable<unknown>>;
};

export function buildRequestBody(request: CompletionRequest): Record<string, unknown> {
  if (request.effort !== "low" && request.effort !== "medium" && request.effort !== "high") {
    throw new Error("This desk only sends reasoning effort low, medium, or high.");
  }
  const maxTokens = Math.max(request.maxTokens, MIN_MAX_TOKENS);
  const body: Record<string, unknown> = {
    model: request.target === "bedrock" ? BEDROCK_MODEL_ID : MODEL_ID,
    messages: request.messages,
    max_tokens: maxTokens,
    stream: true,
    stream_options: { include_usage: true },
  };
  if (request.target === "bedrock") {
    body.reasoning_effort = request.effort;
    return body;
  }
  body.reasoning = { effort: request.effort };
  return body;
}

export async function completeWithClient(
  chat: ChatCompletionsLike,
  request: CompletionRequest,
  now: () => number = () => performance.now(),
): Promise<CompletionResult> {
  const started = now();
  const stream = await chat.create(buildRequestBody(request));
  let content = "";
  let reasoningText = "";
  let inputTokens = 0;
  let completionTokens = 0;
  let reasoningTokens = 0;
  let provider: string | undefined;
  for await (const chunk of stream) {
    const read = readChunk(chunk);
    content += read.content;
    reasoningText += read.reasoning;
    if (read.usage) {
      inputTokens = read.usage.input;
      completionTokens = read.usage.output;
      reasoningTokens = read.usage.reasoning;
    }
    if (read.provider) provider = read.provider;
  }
  const generationMs = Math.max(0, now() - started);
  return {
    content,
    reasoningText,
    inputTokens,
    outputTokens: billedOutputTokens(completionTokens, reasoningTokens),
    reasoningTokens,
    generationMs,
    provider,
  };
}

export function createCompletionClient(env: Record<string, string | undefined>): {
  complete: (request: CompletionRequest) => Promise<CompletionResult>;
} {
  return {
    complete(request) {
      const client = clientFor(env, request.target);
      const chat = client.chat.completions as unknown as ChatCompletionsLike;
      return completeWithClient(chat, request);
    },
  };
}

function clientFor(env: Record<string, string | undefined>, target: LiveTarget): OpenAI {
  if (target === "bedrock") {
    const token = env.AWS_BEARER_TOKEN_BEDROCK?.trim() ?? "";
    return createBedrock(token, bedrockRegion(env));
  }
  return createOpenRouter(env.OPENROUTER_API_KEY?.trim() ?? "");
}

function readChunk(chunk: unknown): {
  content: string;
  reasoning: string;
  provider?: string;
  usage?: { input: number; output: number; reasoning: number };
} {
  if (!chunk || typeof chunk !== "object") return { content: "", reasoning: "" };
  const record = chunk as {
    provider?: unknown;
    choices?: Array<{ delta?: { content?: unknown; reasoning?: unknown; reasoning_content?: unknown } }>;
    usage?: {
      prompt_tokens?: unknown;
      completion_tokens?: unknown;
      completion_tokens_details?: { reasoning_tokens?: unknown };
    } | null;
  };
  const delta = record.choices?.[0]?.delta;
  const usage = record.usage
    ? {
        input: numberOrZero(record.usage.prompt_tokens),
        output: numberOrZero(record.usage.completion_tokens),
        reasoning: numberOrZero(record.usage.completion_tokens_details?.reasoning_tokens),
      }
    : undefined;
  return {
    content: typeof delta?.content === "string" ? delta.content : "",
    reasoning:
      (typeof delta?.reasoning === "string" ? delta.reasoning : "") +
      (typeof delta?.reasoning_content === "string" ? delta.reasoning_content : ""),
    provider: typeof record.provider === "string" ? record.provider : undefined,
    usage,
  };
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
