import { measureLiveMeter } from "../shared/meter.ts";
import { OLLAMA_MODEL, type Meter, type ReasoningSetting } from "../shared/types.ts";
import { readNdjson } from "./stream.ts";

export type LiveImage = { mediaType: string; dataBase64: string };

export type LiveOk = { ok: true; text: string; meter: Meter; reasoning: ReasoningSetting };
export type LiveFail = { ok: false; message: string; partialText: string; meter: Meter | null };
export type LiveOutcome = LiveOk | LiveFail;

type OllamaChunk = {
  error?: string;
  done?: boolean;
  eval_count?: number;
  message?: { content?: string; thinking?: string };
};

export async function streamOllama(options: {
  host: string;
  prompt: string;
  images: LiveImage[];
  signal: AbortSignal;
  fetchImpl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
  now: () => number;
  onContent: (text: string) => void;
}): Promise<LiveOutcome> {
  const low = await once(options, "low");
  if (!low.reasoningRejected) return low.outcome;
  return (await once(options, "off")).outcome;
}

async function once(
  options: {
    host: string;
    prompt: string;
    images: LiveImage[];
    signal: AbortSignal;
    fetchImpl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
    now: () => number;
    onContent: (text: string) => void;
  },
  reasoning: ReasoningSetting,
): Promise<{ outcome: LiveOutcome; reasoningRejected: boolean }> {
  const startedAtMs = options.now();
  let response: Response;
  try {
    response = await options.fetchImpl(`${options.host}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: options.signal,
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: true,
        think: reasoning === "low" ? "low" : false,
        messages: [
          {
            role: "user",
            content: options.prompt,
            images: options.images.map((image) => image.dataBase64),
          },
        ],
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ollama request failed";
    return {
      reasoningRejected: false,
      outcome: { ok: false, message: `Ollama did not answer: ${message}`, partialText: "", meter: null },
    };
  }

  if (!response.ok) {
    const text = await response.text();
    const rejected = reasoning === "low" && /think|reasoning/i.test(text);
    return {
      reasoningRejected: rejected,
      outcome: {
        ok: false,
        message: `Ollama returned ${response.status}: ${text.slice(0, 240)}`,
        partialText: "",
        meter: null,
      },
    };
  }

  if (!response.body) {
    return {
      reasoningRejected: false,
      outcome: { ok: false, message: "Ollama returned an empty body.", partialText: "", meter: null },
    };
  }

  let text = "";
  let firstContentAtMs: number | null = null;
  let evalCount: number | null = null;
  let streamError: string | null = null;
  await readNdjson(response.body, options.signal, (line) => {
    let chunk: OllamaChunk;
    try {
      chunk = JSON.parse(line) as OllamaChunk;
    } catch {
      return;
    }
    if (chunk.error) streamError = chunk.error;
    const content = chunk.message?.content ?? "";
    if (content) {
      if (firstContentAtMs === null) firstContentAtMs = options.now();
      text += content;
      options.onContent(content);
    }
    if (typeof chunk.eval_count === "number") evalCount = chunk.eval_count;
  });

  const meter = measureLiveMeter({
    startedAtMs,
    firstContentAtMs,
    finishedAtMs: options.now(),
    outputTokens: evalCount,
    streamedChars: text.length,
    counter: evalCount === null ? null : "eval_count",
    reasoning,
    provider: "ollama",
    model: OLLAMA_MODEL,
  });

  if (streamError && text.length === 0) {
    return {
      reasoningRejected: false,
      outcome: { ok: false, message: streamError, partialText: "", meter: null },
    };
  }
  if (text.length === 0) {
    return {
      reasoningRejected: false,
      outcome: { ok: false, message: streamError ?? "Ollama returned no content.", partialText: "", meter },
    };
  }
  return { reasoningRejected: false, outcome: { ok: true, text, meter, reasoning } };
}
