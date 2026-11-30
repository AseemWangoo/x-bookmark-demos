import { offsetPair } from "../shared/offsets.ts";
import type {
  AudioBlock,
  DocumentBlock,
  FunctionResultStep,
  MediaKind,
  OfficialMime,
  VideoBlock,
} from "../shared/types.ts";

export const INLINE_REQUEST_BUDGET_BYTES = 20 * 1024 * 1024;

export type LoadedMedia = {
  id: string;
  kind: MediaKind;
  mimeType: OfficialMime;
  filename: string;
  bytes: Uint8Array;
  durationSec?: number;
  pageCount?: number;
  title: string;
  src: string;
  poster?: string;
  captions?: string;
  transcript?: string;
};

export type MediaCarrier = { data?: string; uri?: string };

export async function resolveCarrier(
  bytes: Uint8Array,
  options: { inlineByteLimit: number; upload?: (bytes: Uint8Array) => Promise<string> },
): Promise<MediaCarrier> {
  if (bytes.byteLength > options.inlineByteLimit) {
    if (!options.upload) {
      throw new Error("That file is larger than the inline function-result budget. Use a shorter clip.");
    }
    return { uri: await options.upload(bytes) };
  }
  return { data: Buffer.from(bytes).toString("base64") };
}

export function sliceClipResult(input: {
  callId: string;
  start: number;
  end: number;
  carrier: MediaCarrier;
  label: string;
}): FunctionResultStep {
  const offsets = offsetPair(input.start, input.end);
  const video: VideoBlock = {
    type: "video",
    mime_type: "video/mp4",
    ...input.carrier,
    processing: { type: "static", start_offset: offsets.start_offset, end_offset: offsets.end_offset },
  };
  return {
    type: "function_result",
    name: "sliceClip",
    call_id: input.callId,
    result: [{ type: "text", text: input.label }, video],
  };
}

export function extractAudioResult(input: {
  callId: string;
  kind: MediaKind;
  mimeType: OfficialMime;
  start?: number;
  end?: number;
  durationSec?: number;
  carrier: MediaCarrier;
  label: string;
}): FunctionResultStep {
  const partial = (input.start === undefined) !== (input.end === undefined);
  if (partial) throw new Error("extractAudio needs both start and end when a range is set.");
  if (input.kind === "video") {
    const start = input.start ?? 0;
    const end = input.end ?? input.durationSec;
    if (end === undefined) throw new Error("extractAudio on video needs a range or a known duration.");
    const offsets = offsetPair(start, end);
    const video: VideoBlock = {
      type: "video",
      mime_type: "video/mp4",
      ...input.carrier,
      processing: {
        type: "static",
        start_offset: offsets.start_offset,
        end_offset: offsets.end_offset,
        content_layers: ["audio"],
      },
    };
    return {
      type: "function_result",
      name: "extractAudio",
      call_id: input.callId,
      result: [{ type: "text", text: input.label }, video],
    };
  }
  if (input.mimeType !== "audio/wav" && input.mimeType !== "audio/mpeg") {
    throw new Error("extractAudio needs an audio or video file.");
  }
  const offsets =
    input.start !== undefined && input.end !== undefined ? offsetPair(input.start, input.end) : undefined;
  const audio: AudioBlock = {
    type: "audio",
    mime_type: input.mimeType,
    ...input.carrier,
    ...(offsets
      ? { processing: { type: "static" as const, start_offset: offsets.start_offset, end_offset: offsets.end_offset } }
      : {}),
  };
  return {
    type: "function_result",
    name: "extractAudio",
    call_id: input.callId,
    result: [{ type: "text", text: input.label }, audio],
  };
}

export function getPageResult(input: {
  callId: string;
  page: number;
  carrier: MediaCarrier;
  label: string;
}): FunctionResultStep {
  if (!Number.isInteger(input.page) || input.page < 1) {
    throw new Error("getPage n must be a 1-indexed page number.");
  }
  const document: DocumentBlock = {
    type: "document",
    mime_type: "application/pdf",
    ...input.carrier,
    processing: { type: "static", page_options: { start_page: input.page, end_page: input.page } },
  };
  return {
    type: "function_result",
    name: "getPage",
    call_id: input.callId,
    result: [{ type: "text", text: input.label }, document],
  };
}

export function errorResult(name: string, callId: string, message: string): FunctionResultStep {
  return {
    type: "function_result",
    name,
    call_id: callId,
    is_error: true,
    result: [{ type: "text", text: message }],
  };
}
