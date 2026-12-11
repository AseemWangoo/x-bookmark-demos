import OpenAI from "openai";

import { measureLiveMeter } from "../shared/meter.ts";
import { OPENROUTER_BASE_URL, OPENROUTER_MODEL, type Meter, type ReasoningSetting } from "../shared/types.ts";
import type { LiveFail, LiveImage, LiveOk, LiveOutcome } from "./ollama.ts";

export async function streamOpenRouter(options: {
  apiKey: string;
  prompt: string;
  images: LiveImage[];
  signal: AbortSignal;
  fetchImpl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
  now: () => number;
  onContent: (text: string) => void;
}): Promise<LiveOutcome> {
  if (!options.apiKey) {
    return { ok: false, message: "OPENROUTER_API_KEY is not set.", partialText: "", meter: null };
  }
  const low = await once(options, "low");
  if (low.ok || !low.reasoningRejected) return low.outcome;
  return (await once(options, "off")).outcome;
}

async function once(
  options: {
    apiKey: string;
    prompt: string;
    images: LiveImage[];
    signal: AbortSignal;
    fetchImpl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
    now: () => number;
    onContent: (text: string) => void;
  },
  reasoning: ReasoningSetting,
): Promise<{ outcome: LiveOutcome; reasoningRejected: boolean; ok: boolean }> {
  const client = new OpenAI({
    apiKey: options.apiKey,
    baseURL: OPENROUTER_BASE_URL,
    fetch: options.fetchImpl,
  });
  const startedAtMs = options.now();
  let stream: Awaited<ReturnType<typeof client.chat.completions.create>>;
  try {
    stream = await client.chat.completions.create(
      {
        model: OPENROUTER_MODEL,
        stream: true,
        stream_options: { include_usage: true },
        reasoning_effort: reasoning === "low" ? "low" : "none",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: options.prompt },
              ...options.images.map((image) => ({
                type: "image_url" as const,
                image_url: { url: `data:${image.mediaType};base64,${image.dataBase64}` },
              })),
            ],
          },
        ],
      },
      { signal: options.signal },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "OpenRouter request failed";
    const rejected = reasoning === "low" && error instanceof OpenAI.APIError && /reasoning|effort/i.test(message);
    const fail: LiveFail = {
      ok: false,
      message: `OpenRouter did not answer: ${message}`,
      partialText: "",
      meter: null,
    };
    return { outcome: fail, reasoningRejected: rejected, ok: false };
  }

  let text = "";
  let firstContentAtMs: number | null = null;
  let completionTokens: number | null = null;
  try {
    for await (const chunk of stream) {
      if (options.signal.aborted) break;
      const content = chunk.choices[0]?.delta?.content;
      if (typeof content === "string" && content.length > 0) {
        if (firstContentAtMs === null) firstContentAtMs = options.now();
        text += content;
        options.onContent(content);
      }
      if (typeof chunk.usage?.completion_tokens === "number") {
        completionTokens = chunk.usage.completion_tokens;
      }
    }
  } catch (error) {
    if (text.length === 0) {
      const message = error instanceof Error ? error.message : "OpenRouter stream failed";
      return {
        ok: false,
        reasoningRejected: false,
        outcome: { ok: false, message, partialText: "", meter: null },
      };
    }
  }

  const meter: Meter = measureLiveMeter({
    startedAtMs,
    firstContentAtMs,
    finishedAtMs: options.now(),
    outputTokens: completionTokens,
    streamedChars: text.length,
    counter: completionTokens === null ? null : "completion_tokens",
    reasoning,
    provider: "openrouter",
    model: OPENROUTER_MODEL,
  });
  if (text.length === 0) {
    return {
      ok: false,
      reasoningRejected: false,
      outcome: { ok: false, message: "OpenRouter returned no content.", partialText: "", meter },
    };
  }
  const ok: LiveOk = { ok: true, text, meter, reasoning };
  return { outcome: ok, reasoningRejected: false, ok: true };
}
