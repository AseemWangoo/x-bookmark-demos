import type { DiffLineKind } from "./types.ts";

export function classifyDiffLine(line: string): DiffLineKind {
  if (line === "(no changes)") return "none";
  if (line === "...") return "sep";
  if (line.startsWith("+ ")) return "add";
  if (line.startsWith("- ")) return "remove";
  return "plain";
}

export function looksLikeDiff(text: string): boolean {
  if (text === "(no changes)") return true;
  const lines = text.split("\n");
  return lines.some((line) => line.startsWith("+ ") || line === "...");
}

export function diffChanged(text: string): boolean {
  return text !== "(no changes)";
}

export type SnapshotRefHit = {
  ref: string;
  role: string;
  name: string;
  line: string;
};

const REF_LINE =
  /^\s*-?\s*-?\s*([a-zA-Z0-9_-]+)(?: "((?:\\.|[^"\\])*)")? \[ref=(e\d+)\]/;

export function parseSnapshotRefs(text: string): SnapshotRefHit[] {
  const hits: SnapshotRefHit[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^[+-] /, "");
    const match = REF_LINE.exec(line);
    if (!match) continue;
    hits.push({
      role: match[1] ?? "",
      name: unescapeName(match[2] ?? ""),
      ref: match[3] ?? "",
      line,
    });
  }
  return hits;
}

export function findRef(
  text: string,
  role: string,
  name: string,
): string {
  const hits = parseSnapshotRefs(text);
  const exact = hits.find((hit) => hit.role === role && hit.name === name);
  if (exact) return exact.ref;
  const loose = hits.find(
    (hit) => hit.role === role && hit.name.toLowerCase().includes(name.toLowerCase()),
  );
  if (loose) return loose.ref;
  throw new Error(`No ${role} named ${JSON.stringify(name)} in snapshot`);
}

function unescapeName(value: string): string {
  try {
    return JSON.parse(`"${value}"`) as string;
  } catch {
    return value;
  }
}
