import { GoogleGenAI } from "@google/genai";

import { parseCitations } from "../shared/citations.ts";
import { MODEL_ID, RECORDED_BANNER, type AskView, type ThinkingLevel, type TraceEvent } from "../shared/types.ts";
import { continueAfterTools, type HistoryStep } from "./history.ts";
import { INLINE_REQUEST_BUDGET_BYTES, type LoadedMedia } from "./media.ts";
import { mediaView } from "./recorded.ts";
import { runModelCall, TOOL_DECLARATIONS, type CarrierOptions } from "./tools.ts";

const MAX_HOPS = 4;

export type InteractionResponse = {
  id?: string;
  output_text?: string;
  steps?: HistoryStep[];
};

export type GenaiLike = {
  interactions: {
    create: (params: {
      model: typeof MODEL_ID;
      input: unknown;
      tools: typeof TOOL_DECLARATIONS;
      system_instruction: string;
      generation_config: { thinking_level: ThinkingLevel };
      store: true;
      previous_interaction_id?: string;
    }) => Promise<InteractionResponse>;
  };
  files: {
    upload: (params: { file: Blob; config?: { mimeType?: string; displayName?: string } }) => Promise<{
      uri?: string;
      name?: string;
      state?: string;
      error?: { message?: string };
    }>;
    get: (params: { name: string }) => Promise<{
      uri?: string;
      name?: string;
      state?: string;
      error?: { message?: string };
    }>;
  };
};

export function createGoogleClient(apiKey: string): GenaiLike {
  const ai = new GoogleGenAI({ apiKey, vertexai: false });
  return {
    interactions: {
      create: (params) => ai.interactions.create(params as never) as Promise<InteractionResponse>,
    },
    files: {
      upload: (params) => ai.files.upload(params),
      get: (params) => ai.files.get(params),
    },
  };
}

export async function uploadForUri(client: GenaiLike, bytes: Uint8Array, mimeType: string, filename: string): Promise<string> {
  const blob = new Blob([bytes], { type: mimeType });
  let file = await client.files.upload({ file: blob, config: { mimeType, displayName: filename } });
  for (let attempt = 0; attempt < 8 && file.state === "PROCESSING" && file.name; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    file = await client.files.get({ name: file.name });
  }
  if (file.state === "FAILED") {
    throw new Error(file.error?.message || "Files API upload failed.");
  }
  if (!file.uri) throw new Error("Files API upload did not return a uri.");
  return file.uri;
}

export async function liveAsk(client: GenaiLike, media: LoadedMedia, question: string, thinkingLevel: ThinkingLevel): Promise<AskView> {
  const carrier: CarrierOptions = {
    inlineByteLimit: INLINE_REQUEST_BUDGET_BYTES,
    upload: (bytes) => uploadForUri(client, bytes, media.mimeType, media.filename),
  };
  const prompt = userPrompt(question, media);
  let history: HistoryStep[] = [{ type: "user_input", content: [{ type: "text", text: prompt }] }];
  let input: unknown = [{ type: "text", text: prompt }];
  let previousId: string | undefined;
  const trace: TraceEvent[] = [];
  let answer = "";

  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const response = await client.interactions.create({
      model: MODEL_ID,
      input,
      tools: TOOL_DECLARATIONS,
      system_instruction: systemInstruction(media),
      generation_config: { thinking_level: thinkingLevel },
      store: true,
      ...(previousId ? { previous_interaction_id: previousId } : {}),
    });
    const steps = response.steps ?? [];
    const calls = steps.filter(isFunctionCall);
    if (calls.length === 0) {
      answer = (response.output_text ?? textFromSteps(steps)).trim();
      break;
    }
    const results = [];
    for (let index = 0; index < calls.length; index += 1) {
      const call = calls[index];
      if (!call) continue;
      const executed = await runModelCall(media, call, carrier, `live-${hop}-${index}`);
      results.push(executed.result);
      if (executed.trace) trace.push(executed.trace);
    }
    const next = continueAfterTools({
      stored: Boolean(response.id),
      previousId: response.id,
      history,
      modelSteps: steps,
      results,
    });
    history = next.history;
    input = next.input;
    previousId = next.previous_interaction_id;
  }

  if (!answer) {
    answer = "Live mode stopped after four tool rounds without a final text answer.";
  }
  return {
    mode: "live",
    banner: "Live mode — paid Gemini API key",
    answer,
    citations: parseCitations(answer),
    trace,
    media: mediaView(media),
    fallback: null,
    model: MODEL_ID,
  };
}

function isFunctionCall(step: HistoryStep): step is HistoryStep & { type: "function_call" } {
  return step.type === "function_call";
}

function textFromSteps(steps: HistoryStep[]): string {
  const chunks: string[] = [];
  for (const step of steps) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block && typeof block === "object" && "text" in block && typeof block.text === "string") chunks.push(block.text);
    }
  }
  return chunks.join("\n").trim();
}

function userPrompt(question: string, media: LoadedMedia): string {
  const detail = media.kind === "pdf" ? `${media.pageCount ?? "an unknown number of"} pages` : `${media.durationSec ?? "an unknown number of"} seconds`;
  return `Attached file ${media.filename} (${media.mimeType}, ${detail}). Question: ${question}`;
}

function systemInstruction(media: LoadedMedia): string {
  const tool =
    media.kind === "pdf"
      ? "Call getPage with n before you answer. Do not call sliceClip or extractAudio."
      : media.kind === "audio"
        ? "Call extractAudio before you answer. Pass start and end in seconds when you want a range."
        : "Call sliceClip with start and end in seconds before you answer. Call extractAudio when you need the soundtrack.";
  return [
    "You are Clip Detective on gemini-4-neon via the Gemini API Interactions surface.",
    "The file bytes are not in this message. Inspect them with the tools. Each tool returns real media.",
    tool,
    "Cite clock times as m:ss, such as 0:04, or seconds with an s suffix, such as 4.0s.",
    "Cite PDF pages as page N. Only cite a time or page a tool inspected.",
    "This is not Antigravity and not OAuth. gemini-4-neon is not on the Gemini API Free tier.",
  ].join(" ");
}

export const LIVE_MISSING_KEY = `${RECORDED_BANNER}. Live mode needs a paid GEMINI_API_KEY. Neon is not on the Gemini API Free tier.`;
