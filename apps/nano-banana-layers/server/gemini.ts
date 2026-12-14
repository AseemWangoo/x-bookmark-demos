import { Background, GoogleGenAI, ImageTask, Modality, ThinkingLevel } from "@google/genai";

import { nearestAspectRatio, type AspectRatio } from "../shared/aspect.ts";
import {
  LIVE_TIMEOUT_MS,
  MODEL_ID,
  type ImageMime,
  type LayerKind,
} from "../shared/types.ts";
import { DECOMPOSE_LAYER_NAMES, parseLayerParts, type ModelResponse } from "./layers.ts";

export type GeminiCaller = {
  generateContent: (request: GeminiRequest) => Promise<ModelResponse>;
};

export type GeminiRequest = {
  model: typeof MODEL_ID;
  contents: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }>;
  config: {
    responseModalities: Modality[];
    thinkingConfig: { thinkingLevel: ThinkingLevel };
    imageConfig: {
      background: Background;
      aspectRatio: string;
      imageSize: "2K";
      task?: ImageTask;
    };
    abortSignal: AbortSignal;
    httpOptions: { timeout: number };
  };
};

const DECOMPOSE_PROMPT = [
  "Decompose this image into 4 separate full-canvas registered layers, keeping every element at its EXACT original pixel coordinates and scale (do not re-center, enlarge, or crop any layer):",
  '(1) the clean, fully inpainted background, named "Inpainted background";',
  '(2) the main subject on a transparent background, named "Subject";',
  '(3) graphic accents on a transparent background, named "Graphic accents";',
  '(4) any raster text or wordmark on a transparent background, named "Raster text".',
  "Leave vector-editable copy out of the raster layers.",
].join(" ");

const SVG_PROMPT = [
  "Convert this image into layered SVG with grouped layers and editable <text> elements.",
  "Keep the layout registered to the source frame.",
  "Give every <text> element a stable id.",
].join(" ");

export function geminiClientOptions(apiKey: string): {
  apiKey: string;
  httpOptions: { apiVersion: "v1beta"; timeout: number };
} {
  return {
    apiKey,
    httpOptions: { apiVersion: "v1beta", timeout: LIVE_TIMEOUT_MS },
  };
}

export function aspectFor(width: number | null, height: number | null, fallback: AspectRatio): AspectRatio {
  if (!width || !height) return fallback;
  return nearestAspectRatio(width, height);
}

export function decomposeRequest(input: {
  mimeType: ImageMime;
  dataBase64: string;
  aspectRatio: string;
  signal?: AbortSignal;
}): GeminiRequest {
  return {
    model: MODEL_ID,
    contents: [
      { inlineData: { mimeType: input.mimeType, data: input.dataBase64 } },
      { text: DECOMPOSE_PROMPT },
    ],
    config: imageConfig({
      aspectRatio: input.aspectRatio,
      background: Background.AUTO,
      signal: input.signal,
    }),
  };
}

export function svgLayerRequest(input: {
  mimeType: ImageMime;
  dataBase64: string;
  aspectRatio: string;
  signal?: AbortSignal;
}): GeminiRequest {
  return {
    model: MODEL_ID,
    contents: [
      { inlineData: { mimeType: input.mimeType, data: input.dataBase64 } },
      { text: SVG_PROMPT },
    ],
    config: imageConfig({
      aspectRatio: input.aspectRatio,
      background: Background.AUTO,
      task: ImageTask.SVG_LAYERING,
      signal: input.signal,
    }),
  };
}

export function recolorRequest(input: {
  mimeType: ImageMime;
  dataBase64: string;
  aspectRatio: string;
  hex: string;
  kind: LayerKind;
  signal?: AbortSignal;
}): GeminiRequest {
  const prompt = [
    `Recolor this layer to ${input.hex}.`,
    "Keep the silhouette, transparency, and full-canvas registration.",
    "Do not add new objects.",
    input.kind === "background"
      ? "This layer is the opaque background."
      : "This layer is a foreground on a transparent background.",
    "Exact hex match is a publisher claim, not a guarantee.",
  ].join(" ");
  return {
    model: MODEL_ID,
    contents: [
      { inlineData: { mimeType: input.mimeType, data: input.dataBase64 } },
      { text: prompt },
    ],
    config: imageConfig({
      aspectRatio: input.aspectRatio,
      background: Background.AUTO,
      signal: input.signal,
    }),
  };
}

export function createGeminiCaller(apiKey: string): GeminiCaller {
  const ai = new GoogleGenAI(geminiClientOptions(apiKey));
  return {
    generateContent: (request) => ai.models.generateContent(request),
  };
}

export function readModelImages(response: ModelResponse) {
  return parseLayerParts(response.candidates?.[0]?.content?.parts ?? [], DECOMPOSE_LAYER_NAMES);
}

function imageConfig(input: {
  aspectRatio: string;
  background: Background;
  task?: ImageTask;
  signal?: AbortSignal;
}): GeminiRequest["config"] {
  const timeout = AbortSignal.timeout(LIVE_TIMEOUT_MS);
  const abortSignal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  return {
    responseModalities: [Modality.TEXT, Modality.IMAGE],
    thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
    imageConfig: {
      background: input.background,
      aspectRatio: input.aspectRatio,
      imageSize: "2K",
      ...(input.task ? { task: input.task } : {}),
    },
    abortSignal,
    httpOptions: { timeout: LIVE_TIMEOUT_MS },
  };
}
