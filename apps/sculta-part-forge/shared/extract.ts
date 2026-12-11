const FENCE = /```(?:sculta|sculta-pipe|pipe)?\s*([\s\S]*?)```/i;
const PIPE_START = /^(?:units\s*\(|[A-Za-z_][\w]*\s*=)/;

export function extractPipe(raw: string): string {
  const trimmed = raw.trim();
  const fenced = FENCE.exec(trimmed);
  const body = (fenced?.[1] ?? trimmed).trim();
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((line) => PIPE_START.test(line.trim()));
  const script = (start >= 0 ? lines.slice(start) : lines).join("\n").trim();
  if (!script) {
    throw new Error("The model returned no Sculta-Pipe.");
  }
  return script;
}
