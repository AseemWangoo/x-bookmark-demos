import { stepCountIs, streamText, tool, type LanguageModelUsage, type ModelMessage } from "ai";
import { z } from "zod";

import { BASH_DESCRIPTION_FIELD, BASH_TOOL_DESCRIPTION } from "./prompt.ts";
import type { TranscriptItem } from "./transcript.ts";

export const bashInputSchema = z.object({
  command: z.string(),
  timeout_s: z.number().optional(),
  description: z.string(),
});

export type BashInput = z.infer<typeof bashInputSchema>;

export function readKnownCost(raw: unknown, metadata: unknown): number | null {
  const bags: unknown[] = [];
  if (isRecord(raw)) bags.push(raw);
  if (isRecord(metadata)) {
    bags.push(metadata);
    if ("gateway" in metadata) bags.push(metadata.gateway);
  }
  for (const bag of bags) {
    if (!isRecord(bag)) continue;
    for (const key of ["totalCost", "cost", "marketCost"] as const) {
      const value = bag[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
    }
  }
  return null;
}

export function toModelMessages(items: TranscriptItem[]): ModelMessage[] {
  const messages: ModelMessage[] = [];
  for (const item of items) {
    if (item.role === "user" && typeof item.content === "string") {
      messages.push({ role: "user", content: item.content });
      continue;
    }
    if (item.role === "assistant" && (typeof item.content === "string" || Array.isArray(item.content))) {
      messages.push({ role: "assistant", content: item.content as AssistantContent });
      continue;
    }
    if (item.role === "tool" && Array.isArray(item.content)) {
      messages.push({ role: "tool", content: item.content as ToolContent });
    }
  }
  return messages;
}

type AssistantContent = Extract<ModelMessage, { role: "assistant" }>["content"];
type ToolContent = Extract<ModelMessage, { role: "tool" }>["content"];

export type TurnResult = {
  text: string;
  toolCalls: number;
  usage: LanguageModelUsage;
  providerMetadata: unknown;
};

export async function streamTurn(options: {
  model: string;
  system: string;
  messages: ModelMessage[];
  abortSignal?: AbortSignal;
  onText: (delta: string) => void;
  onBash: (input: BashInput, toolCallId: string) => Promise<string>;
}): Promise<TurnResult> {
  let toolCalls = 0;
  const result = streamText({
    model: options.model,
    system: options.system,
    messages: options.messages,
    abortSignal: options.abortSignal,
    maxRetries: 0,
    stopWhen: stepCountIs(1),
    tools: {
      bash: tool({
        description: `${BASH_TOOL_DESCRIPTION} ${BASH_DESCRIPTION_FIELD}`,
        inputSchema: bashInputSchema,
        execute: async (input, context) => {
          toolCalls += 1;
          const toolCallId = context.toolCallId;
          return options.onBash(input, toolCallId);
        },
      }),
    },
  });

  for await (const part of result.fullStream) {
    if (part.type === "text-delta") options.onText(part.text);
    if (part.type === "error") {
      const message = part.error instanceof Error ? part.error.message : "model stream error";
      throw new Error(message);
    }
  }

  const [text, usage, providerMetadata] = await Promise.all([result.text, result.usage, result.providerMetadata]);
  return { text, toolCalls, usage, providerMetadata };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
