import { readdirSync, readFileSync } from "node:fs";

export function killProcessGroup(pid: number): void {
  const seen = new Set<number>();
  const pending = [pid];
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    for (const child of childPids(current)) pending.push(child);
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // not a group leader, or already gone
  }
  for (const current of seen) {
    try {
      process.kill(current, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function childPids(parent: number): number[] {
  let entries: string[];
  try {
    entries = readdirSync("/proc");
  } catch {
    return [];
  }
  const pids: number[] = [];
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      const commEnd = stat.lastIndexOf(")");
      if (commEnd < 0) continue;
      const ppid = Number(stat.slice(commEnd + 2).split(" ")[1]);
      if (ppid === parent) pids.push(Number(entry));
    } catch {
      // process exited while we were reading
    }
  }
  return pids;
}

export async function readCapped(
  stream: ReadableStream<Uint8Array> | undefined,
  signal: AbortSignal,
  cap: number,
): Promise<string> {
  if (!stream) return "";
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = "";
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (out.length < cap && !signal.aborted) {
      const next = await reader.read();
      if (next.done) break;
      out += decoder.decode(next.value, { stream: true });
    }
    if (!signal.aborted) out += decoder.decode();
  } catch {
    // reader.cancel() rejects the in-flight read
  } finally {
    signal.removeEventListener("abort", cancel);
    try {
      reader.releaseLock();
    } catch {
      // already released
    }
  }
  return out.slice(0, cap);
}

export function readablePipe(stream: unknown): ReadableStream<Uint8Array> | undefined {
  if (stream && typeof stream === "object" && "getReader" in stream) {
    return stream as ReadableStream<Uint8Array>;
  }
  return undefined;
}
