import type { AnswerSegment, Citation } from "./types.ts";

const CLOCK = /\b(\d{1,2}):([0-5]\d)\b/g;
const SECONDS = /\b(\d+(?:\.\d+)?)s\b/g;
const PAGE = /\bpage\s+(\d+)\b/gi;

export function parseCitations(text: string): Citation[] {
  const found: Citation[] = [];
  for (const match of text.matchAll(CLOCK)) {
    const label = match[0];
    const index = match.index ?? 0;
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    found.push({
      kind: "time",
      label,
      seconds: minutes * 60 + seconds,
      start: index,
      end: index + label.length,
    });
  }
  for (const match of text.matchAll(SECONDS)) {
    const label = match[0];
    const index = match.index ?? 0;
    found.push({
      kind: "time",
      label,
      seconds: Number(match[1]),
      start: index,
      end: index + label.length,
    });
  }
  for (const match of text.matchAll(PAGE)) {
    const page = Number(match[1]);
    if (page < 1) continue;
    const label = match[0];
    const index = match.index ?? 0;
    found.push({
      kind: "page",
      label,
      page,
      start: index,
      end: index + label.length,
    });
  }
  found.sort((a, b) => a.start - b.start || a.end - b.end);
  const kept: Citation[] = [];
  let cursor = -1;
  for (const citation of found) {
    if (citation.start < cursor) continue;
    kept.push(citation);
    cursor = citation.end;
  }
  return kept;
}

export function segmentAnswer(text: string, citations: Citation[]): AnswerSegment[] {
  const segments: AnswerSegment[] = [];
  let cursor = 0;
  for (const citation of citations) {
    if (citation.start < cursor) continue;
    if (citation.start > cursor) {
      segments.push({ type: "text", text: text.slice(cursor, citation.start) });
    }
    segments.push({ type: "citation", citation });
    cursor = citation.end;
  }
  if (cursor < text.length) segments.push({ type: "text", text: text.slice(cursor) });
  return segments;
}

export function normalizeQuestion(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
