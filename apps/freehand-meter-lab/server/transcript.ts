import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { estimateTokens } from "../shared/meter.ts";
import type { HistoryKind, HistoryRow } from "../shared/types.ts";

export type TranscriptItem = Record<string, unknown>;

export type TranscriptState = {
  items: TranscriptItem[];
  savedLen: number;
  sha: string;
  notes: string[];
};

export type EditResult = {
  changed: boolean;
  adopted: boolean;
  before: number;
  edited: number;
  tail: number;
  note: string | null;
  error: string | null;
};

const TRANSCRIPT_NAME = "transcript.json";

export function createTranscript(items: TranscriptItem[] = []): TranscriptState {
  return { items: items.map((item) => structuredClone(item)), savedLen: 0, sha: "", notes: [] };
}

export function transcriptPath(directory: string): string {
  return join(directory, TRANSCRIPT_NAME);
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function writeTranscript(directory: string, state: TranscriptState): void {
  const raw = `${JSON.stringify({ items: state.items }, null, 1)}\n`;
  writeFileSync(transcriptPath(directory), raw, "utf8");
  const bytes = new TextEncoder().encode(raw);
  state.sha = sha256(bytes);
  state.savedLen = state.items.length;
}

export function loadIfEdited(directory: string, state: TranscriptState): EditResult {
  const path = transcriptPath(directory);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(readFileSync(path));
  } catch {
    return { changed: false, adopted: false, before: state.savedLen, edited: state.items.length, tail: 0, note: null, error: null };
  }
  const nextSha = sha256(bytes);
  if (nextSha === state.sha) {
    return { changed: false, adopted: false, before: state.savedLen, edited: state.items.length, tail: 0, note: null, error: null };
  }
  const tail = state.items.slice(state.savedLen);
  const before = state.savedLen;
  try {
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    const items = Array.isArray(data) ? data : isRecord(data) ? data.items : undefined;
    if (!Array.isArray(items) || !items.every(isRecord)) {
      throw new Error('expected {"items": [ {...}, ... ]}');
    }
    state.items = [...items, ...tail];
    state.sha = nextSha;
    const kept = tail.length > 0 ? `; the ${tail.length} ${tail.length === 1 ? "item" : "items"} of the current turn ${tail.length === 1 ? "was" : "were"} appended after them` : "";
    const note = `[harness] loaded your edited transcript.json (${before} -> ${items.length} items${kept}).`;
    state.notes.push(note);
    return { changed: true, adopted: true, before, edited: items.length, tail: tail.length, note, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid transcript";
    const note = `[harness] transcript.json was edited but could not be loaded (${message}); the previous transcript is used.`;
    state.notes.push(note);
    state.sha = nextSha;
    return { changed: true, adopted: false, before, edited: state.items.length, tail: tail.length, note, error: message };
  }
}

export function fileChanged(directory: string, state: TranscriptState): boolean {
  try {
    const bytes = new Uint8Array(readFileSync(transcriptPath(directory)));
    return sha256(bytes) !== state.sha;
  } catch {
    return false;
  }
}

export function contextTokens(state: TranscriptState): number {
  return estimateTokens(state.items);
}

export function historyRows(items: TranscriptItem[]): HistoryRow[] {
  return items.map((item, index) => describeItem(item, index));
}

function describeItem(item: TranscriptItem, index: number): HistoryRow {
  const role = typeof item.role === "string" ? item.role : "other";
  const content = item.content;
  if (role === "user" && typeof content === "string") {
    const harness = content.startsWith("[harness]");
    return {
      id: `item-${index}`,
      kind: harness ? "harness" : "user",
      title: harness ? "Harness" : "Task",
      detail: clip(content),
    };
  }
  if (role === "assistant") {
    const tool = toolCallOf(content);
    if (tool) {
      return {
        id: `item-${index}`,
        kind: "assistant",
        title: tool.description || "Run bash",
        detail: tool.command,
      };
    }
    return { id: `item-${index}`, kind: "assistant", title: "Assistant", detail: clip(textOf(content)) };
  }
  if (role === "tool") {
    return { id: `item-${index}`, kind: "tool", title: "Result", detail: clip(textOf(content)) };
  }
  return { id: `item-${index}`, kind: kindOf(role), title: role, detail: clip(JSON.stringify(item)) };
}

function kindOf(role: string): HistoryKind {
  switch (role) {
    case "user":
    case "assistant":
    case "tool":
    case "harness":
    case "other":
      return role;
    default:
      return "other";
  }
}

function toolCallOf(content: unknown): { description: string; command: string } | null {
  if (!Array.isArray(content)) return null;
  for (const part of content) {
    if (!isRecord(part) || part.type !== "tool-call") continue;
    const input = isRecord(part.input) ? part.input : {};
    return {
      description: typeof input.description === "string" ? input.description : "",
      command: typeof input.command === "string" ? input.command : "",
    };
  }
  return null;
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const chunks: string[] = [];
  for (const part of content) {
    if (!isRecord(part)) continue;
    if (typeof part.text === "string") chunks.push(part.text);
    if (typeof part.output === "string") chunks.push(part.output);
    if (isRecord(part.output) && typeof part.output.value === "string") chunks.push(part.output.value);
  }
  return chunks.join("\n");
}

function clip(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > 220 ? `${oneLine.slice(0, 217)}…` : oneLine;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function userItem(text: string): TranscriptItem {
  return { role: "user", content: text };
}

export function assistantTextItem(text: string): TranscriptItem {
  return { role: "assistant", content: [{ type: "text", text }] };
}

export function assistantToolItem(toolCallId: string, input: { command: string; timeout_s?: number; description: string }): TranscriptItem {
  return {
    role: "assistant",
    content: [{ type: "tool-call", toolCallId, toolName: "bash", input }],
  };
}

export function toolResultItem(toolCallId: string, output: string): TranscriptItem {
  return {
    role: "tool",
    content: [{ type: "tool-result", toolCallId, toolName: "bash", output: { type: "text", value: output } }],
  };
}

export function pruneCommand(items: TranscriptItem[]): string {
  const payload = `${JSON.stringify({ items }, null, 1)}\n`;
  const b64 = Buffer.from(payload, "utf8").toString("base64");
  return `bun -e 'await Bun.write("transcript.json", Buffer.from(${JSON.stringify(b64)}, "base64"))'`;
}
