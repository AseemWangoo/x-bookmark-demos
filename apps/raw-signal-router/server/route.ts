import { INPUT_TEXT, MODEL_ID } from "../shared/labels.ts";
import { mapMime, type BlockType } from "../shared/mime.ts";
import { ROUTE_QUESTIONS } from "../shared/questions.ts";

export function mediaBlock(block: BlockType, data: string, mimeType: string) {
  switch (block) {
    case "audio":
      return { type: "audio" as const, data, mime_type: mimeType };
    case "document":
      return { type: "document" as const, data, mime_type: mimeType };
    case "image":
      return { type: "image" as const, data, mime_type: mimeType };
    case "video":
      return { type: "video" as const, data, mime_type: mimeType };
    default: {
      const unreachable: never = block;
      return unreachable;
    }
  }
}

export function buildDecisionRequest(input: { block: BlockType; data: string; mimeType: string }) {
  return {
    model: MODEL_ID,
    api_version: "v1beta" as const,
    input: [textBlock(), mediaBlock(input.block, input.data, input.mimeType)],
    questions: ROUTE_QUESTIONS,
  };
}

export function textBlock() {
  return { type: "text" as const, text: INPUT_TEXT };
}

export function mappingFor(mime: string) {
  return mapMime(mime);
}
