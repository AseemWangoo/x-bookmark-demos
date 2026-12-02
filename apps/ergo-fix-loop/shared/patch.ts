export type PatchResult = { ok: true; source: string } | { ok: false; error: string };

type HunkLine = { kind: "context" | "remove" | "add"; text: string };
type Hunk = { oldStart: number; oldCount: number; lines: HunkLine[] };

export function extractDiff(modelText: string): string | undefined {
  const fence = /```(?:diff)?[^\n]*\n([\s\S]*?)```/g;
  for (const match of modelText.matchAll(fence)) {
    const body = match[1]?.trim() ?? "";
    if (body.includes("\n@@") || body.startsWith("@@")) return body;
  }
  const start = modelText.indexOf("--- ");
  if (start < 0) return undefined;
  const raw = modelText.slice(start).trim();
  if (!raw.includes("\n@@") && !raw.startsWith("@@")) return undefined;
  return raw;
}

export function applyUnifiedDiff(source: string, diff: string): PatchResult {
  const parsed = parseUnifiedDiff(diff);
  if (!parsed.ok) return parsed;
  const normalized = source.replaceAll("\r\n", "\n");
  const endsWithNewline = normalized.endsWith("\n");
  const body = normalized.split("\n");
  if (endsWithNewline) body.pop();

  const out: string[] = [];
  let cursor = 0;
  for (const hunk of parsed.hunks) {
    const start = Math.max(0, hunk.oldStart - 1);
    if (start < cursor || start > body.length) {
      return { ok: false, error: "Hunk starts outside the current file." };
    }
    out.push(...body.slice(cursor, start));
    let index = start;
    let oldSeen = 0;
    for (const line of hunk.lines) {
      if (line.kind === "add") {
        out.push(line.text);
        continue;
      }
      oldSeen += 1;
      if (body[index] !== line.text) {
        return { ok: false, error: `Hunk did not match at line ${index + 1}.` };
      }
      if (line.kind === "context") out.push(line.text);
      index += 1;
    }
    if (oldSeen !== hunk.oldCount) {
      return { ok: false, error: "Hunk line count does not match its header." };
    }
    cursor = index;
  }
  out.push(...body.slice(cursor));
  return { ok: true, source: `${out.join("\n")}\n` };
}

function parseUnifiedDiff(diff: string): { ok: true; hunks: Hunk[] } | { ok: false; error: string } {
  const lines = diff.replaceAll("\r\n", "\n").replace(/\n$/, "").split("\n");
  const hunks: Hunk[] = [];
  let current: Hunk | undefined;
  for (const line of lines) {
    if (line.startsWith("--- ") || line.startsWith("+++ ") || line.startsWith("diff ")) continue;
    if (line.startsWith("@@")) {
      const header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!header) return { ok: false, error: "Unreadable hunk header." };
      const oldStart = Number(header[1]);
      const oldCount = header[2] === undefined ? 1 : Number(header[2]);
      current = { oldStart, oldCount, lines: [] };
      hunks.push(current);
      continue;
    }
    if (!current) continue;
    if (line.startsWith("\\")) continue;
    if (line.startsWith("+")) {
      current.lines.push({ kind: "add", text: line.slice(1) });
      continue;
    }
    if (line.startsWith("-")) {
      current.lines.push({ kind: "remove", text: line.slice(1) });
      continue;
    }
    if (line.startsWith(" ")) {
      current.lines.push({ kind: "context", text: line.slice(1) });
      continue;
    }
    return { ok: false, error: "Diff line is not context, an addition, or a removal." };
  }
  if (hunks.length === 0) return { ok: false, error: "No unified diff hunks found." };
  return { ok: true, hunks };
}
