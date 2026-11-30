import { z } from "zod";

import type { ScriptedCall } from "../shared/catalog.ts";
import type { ToolName, TraceEvent } from "../shared/types.ts";
import {
  errorResult,
  extractAudioResult,
  getPageResult,
  resolveCarrier,
  sliceClipResult,
  type LoadedMedia,
  type MediaCarrier,
} from "./media.ts";

const sliceArgs = z.object({ start: z.number().finite().nonnegative(), end: z.number().finite() });
const audioArgs = z.object({
  start: z.number().finite().nonnegative().optional(),
  end: z.number().finite().optional(),
});
const pageArgs = z.object({ n: z.number().int().positive() });

export const TOOL_DECLARATIONS = [
  {
    type: "function" as const,
    name: "sliceClip",
    description: "Return a video slice of the attached file. start and end are seconds from the start of the file.",
    parameters: {
      type: "object",
      properties: {
        start: { type: "number", description: "Start time in seconds. Must be >= 0." },
        end: { type: "number", description: "End time in seconds. Must be greater than start." },
      },
      required: ["start", "end"],
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "extractAudio",
    description:
      "Return audio from the attached file. For video, the result is a video block limited to the audio layer. Optional start and end are seconds and must be sent together.",
    parameters: {
      type: "object",
      properties: {
        start: { type: "number", description: "Optional start time in seconds." },
        end: { type: "number", description: "Optional end time in seconds." },
      },
      additionalProperties: false,
    },
  },
  {
    type: "function" as const,
    name: "getPage",
    description: "Return one PDF page. n is the 1-indexed page number.",
    parameters: {
      type: "object",
      properties: {
        n: { type: "integer", description: "1-indexed page number." },
      },
      required: ["n"],
      additionalProperties: false,
    },
  },
];

export type CarrierOptions = {
  inlineByteLimit: number;
  upload?: (bytes: Uint8Array) => Promise<string>;
};

function readRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return readRecord(JSON.parse(value) as unknown);
    } catch {
      return {};
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

export async function runScriptedCall(
  media: LoadedMedia,
  call: ScriptedCall,
  options: CarrierOptions,
): Promise<TraceEvent> {
  const carrier = await resolveCarrier(media.bytes, options);
  return finish(media, call.name, call.args, call.callId, call.label, carrier);
}

export async function runModelCall(
  media: LoadedMedia,
  call: { id?: string; name?: string; arguments?: unknown },
  options: CarrierOptions,
  fallbackId: string,
): Promise<{ result: ReturnType<typeof errorResult>; trace?: TraceEvent }> {
  const callId = call.id?.trim() || fallbackId;
  const name = call.name ?? "unknown";
  const args = readRecord(call.arguments);
  if (name !== "sliceClip" && name !== "extractAudio" && name !== "getPage") {
    return { result: errorResult(name, callId, `Unknown tool ${name}.`) };
  }
  try {
    const carrier = await resolveCarrier(media.bytes, options);
    const trace = await dispatch(media, name, args, callId, carrier);
    return { result: trace.functionResult, trace };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool failed.";
    const result = errorResult(name, callId, message);
    const numericArgs: Record<string, number> = {};
    for (const [key, value] of Object.entries(args)) {
      if (typeof value === "number") numericArgs[key] = value;
    }
    return {
      result,
      trace: { name, args: numericArgs, label: message, functionResult: result },
    };
  }
}

async function dispatch(
  media: LoadedMedia,
  name: ToolName,
  args: Record<string, unknown>,
  callId: string,
  carrier: MediaCarrier,
): Promise<TraceEvent> {
  switch (name) {
    case "sliceClip": {
      const parsed = sliceArgs.safeParse(args);
      if (!parsed.success) throw new Error("sliceClip needs numeric start and end.");
      if (media.kind !== "video") throw new Error("sliceClip only applies to video.");
      return finish(media, name, parsed.data, callId, `Video ${parsed.data.start}s–${parsed.data.end}s.`, carrier);
    }
    case "extractAudio": {
      const parsed = audioArgs.safeParse(args);
      if (!parsed.success) throw new Error("extractAudio start and end must be numbers.");
      if (media.kind === "pdf") throw new Error("extractAudio does not apply to a PDF.");
      return finish(media, name, parsed.data, callId, audioLabel(parsed.data), carrier);
    }
    case "getPage": {
      const parsed = pageArgs.safeParse(args);
      if (!parsed.success) throw new Error("getPage needs an integer n.");
      if (media.kind !== "pdf") throw new Error("getPage only applies to a PDF.");
      if (media.pageCount !== undefined && parsed.data.n > media.pageCount) {
        throw new Error(`This PDF has ${media.pageCount} pages.`);
      }
      return finish(media, name, parsed.data, callId, `Page ${parsed.data.n}.`, carrier);
    }
    default: {
      const exhaustive: never = name;
      throw new Error(`Unhandled tool ${exhaustive}.`);
    }
  }
}

function audioLabel(args: { start?: number; end?: number }): string {
  if (args.start === undefined && args.end === undefined) return "Full audio.";
  return `Audio ${args.start ?? "?"}s–${args.end ?? "?"}s.`;
}

function finish(
  media: LoadedMedia,
  name: ToolName,
  args: { start?: number; end?: number; n?: number },
  callId: string,
  label: string,
  carrier: MediaCarrier,
): TraceEvent {
  if (name === "sliceClip") {
    if (args.start === undefined || args.end === undefined) throw new Error("sliceClip needs start and end.");
    const functionResult = sliceClipResult({ callId, start: args.start, end: args.end, carrier, label });
    return { name, args: { start: args.start, end: args.end }, label, functionResult };
  }
  if (name === "extractAudio") {
    const functionResult = extractAudioResult({
      callId,
      kind: media.kind,
      mimeType: media.mimeType,
      start: args.start,
      end: args.end,
      durationSec: media.durationSec,
      carrier,
      label,
    });
    const numeric: Record<string, number> = {};
    if (args.start !== undefined) numeric.start = args.start;
    if (args.end !== undefined) numeric.end = args.end;
    return { name, args: numeric, label, functionResult };
  }
  if (args.n === undefined) throw new Error("getPage needs n.");
  const functionResult = getPageResult({ callId, page: args.n, carrier, label });
  return { name, args: { n: args.n }, label, functionResult };
}
