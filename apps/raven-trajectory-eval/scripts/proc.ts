import { readdirSync, readFileSync } from "node:fs";

export type OwnedProcess = {
  pid: number;
  exited: Promise<number | null>;
  stop: () => void;
};

/**
 * The child is its own session. stop() SIGKILLs the process group and cancels
 * stdout/stderr reads so a grandchild cannot hold the pipes open.
 */
export function spawnOwned(
  command: string[],
  options: { cwd?: string; env?: Record<string, string | undefined> },
): OwnedProcess {
  const abort = new AbortController();
  const proc = Bun.spawn(command, {
    cwd: options.cwd,
    env: options.env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    detached: true,
  });
  const stdout = forwardPipe(proc.stdout, process.stdout, abort.signal);
  const stderr = forwardPipe(proc.stderr, process.stderr, abort.signal);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    killProcessGroup(proc.pid);
    abort.abort();
  };
  return {
    pid: proc.pid,
    stop,
    exited: proc.exited.then(async (code) => {
      await Promise.race([Promise.all([stdout, stderr]), delay(400)]);
      return code;
    }),
  };
}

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
    // not a process-group leader, or already gone
  }
  for (const current of seen) {
    try {
      process.kill(current, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

export async function readCapped(
  stream: ReadableStream<Uint8Array> | undefined,
  signal: AbortSignal,
  cap = 8_000,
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
      // already released by cancel
    }
  }
  return out.slice(0, cap);
}

function forwardPipe(
  stream: ReadableStream<Uint8Array> | undefined,
  dest: NodeJS.WriteStream,
  signal: AbortSignal,
): Promise<void> {
  if (!stream) return Promise.resolve();
  const reader = stream.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  return (async () => {
    try {
      while (!signal.aborted) {
        const next = await reader.read();
        if (next.done) break;
        dest.write(next.value);
      }
    } catch {
      // cancelled
    } finally {
      signal.removeEventListener("abort", cancel);
      try {
        reader.releaseLock();
      } catch {
        // already released
      }
    }
  })();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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
