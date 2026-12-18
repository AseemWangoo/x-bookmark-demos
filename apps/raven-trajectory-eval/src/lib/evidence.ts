import { sliceByCodePoints } from "./offsets.ts";
import { renderedText, type TimelineItem } from "./trajectory.ts";

export type EvidenceSource = {
  path?: Array<string | number>;
  message?: number;
  block?: number | null;
  start?: number;
  end?: number;
};

export type EvidencePassage = {
  text: string;
  score?: number;
  start?: number;
  end?: number;
  sources: EvidenceSource[];
};

export function resolveEvidenceSource(source: EvidenceSource, items: TimelineItem[]): TimelineItem | null {
  const path = source.path ?? [];
  if (typeof source.message === "number" && path.length > 0 && path[0] !== source.message && path[0] !== "messages") {
    return resolveAbsolute([source.message, ...path], items);
  }
  if (path.length === 0 && typeof source.message === "number") {
    return resolveAbsolute([source.message], items);
  }
  return resolveAbsolute(path, items);
}

export function resolveAbsolute(path: Array<string | number>, items: TimelineItem[]): TimelineItem | null {
  if (path.length === 0) return null;
  let messageIndex: number | null = null;
  let rest = path;
  const head = path[0];
  if ((head === "messages" || head === "input" || head === "steps") && typeof path[1] === "number") {
    messageIndex = path[1];
    rest = path.slice(1);
  } else if (typeof head === "number") {
    messageIndex = head;
  } else {
    return null;
  }
  const group = items.filter((item) => item.messageIndex === messageIndex);
  if (group.length === 0) return null;

  const toolAt = rest.indexOf("tool_calls");
  if (toolAt >= 0 && typeof rest[toolAt + 1] === "number") {
    const callIndex = rest[toolAt + 1];
    return group.find((item) => item.kind === "tool_call" && item.toolCallIndex === callIndex) ?? null;
  }
  const contentAt = rest.indexOf("content");
  if (contentAt >= 0 && typeof rest[contentAt + 1] === "number") {
    const block = rest[contentAt + 1];
    const call = group.find((item) => item.kind === "tool_call" && item.toolCallIndex === block);
    if (call) return call;
  }
  const turn = group.find((item) => item.kind === "turn");
  const toolResult = group.find((item) => item.kind === "tool_result");
  if (turn) return turn;
  if (toolResult) return toolResult;
  return group[0] ?? null;
}

export function highlightRange(
  body: string,
  evidenceText: string,
  codePointStart?: number,
  codePointEnd?: number,
): { start: number; end: number } | null {
  if (
    typeof codePointStart === "number" &&
    typeof codePointEnd === "number" &&
    codePointEnd > codePointStart &&
    codePointStart >= 0
  ) {
    const slice = sliceByCodePoints(body, codePointStart, codePointEnd);
    if (slice.length > 0) {
      const at = body.indexOf(slice);
      if (at >= 0) return { start: at, end: at + slice.length };
    }
  }
  if (evidenceText.length > 0) {
    const at = body.indexOf(evidenceText);
    if (at >= 0) return { start: at, end: at + evidenceText.length };
  }
  return null;
}

export function itemHighlightRange(item: TimelineItem, text: string, start?: number, end?: number): { start: number; end: number } | null {
  const rendered = renderedText(item);
  const inBody = highlightRange(item.body, text, start, end);
  if (inBody) {
    const titleOffset = item.title ? item.title.length + 1 : 0;
    return { start: inBody.start + titleOffset, end: inBody.end + titleOffset };
  }
  return highlightRange(rendered, text, start, end);
}
