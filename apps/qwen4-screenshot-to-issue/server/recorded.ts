import { formatIssue } from "../shared/issue.ts";
import type { FixtureFile } from "../shared/schema.ts";
import type { ServerEvent } from "../shared/types.ts";
import { delay } from "./stream.ts";

export async function playRecorded(options: {
  fixture: FixtureFile;
  write: (event: ServerEvent) => void;
  delayMs: number;
  signal: AbortSignal;
  fallback: string | null;
}): Promise<void> {
  const { fixture, write, delayMs, signal, fallback } = options;
  if (fallback) write({ type: "notice", message: fallback });
  const text = formatIssue(fixture.draft);
  const size = 48;
  for (let index = 0; index < text.length; index += size) {
    if (signal.aborted) return;
    write({ type: "delta", text: text.slice(index, index + size) });
    await delay(delayMs, signal);
  }
  if (signal.aborted) return;
  write({ type: "draft", draft: fixture.draft, parsed: true });
  write({ type: "meter", meter: fixture.meter });
  write({ type: "done" });
}
