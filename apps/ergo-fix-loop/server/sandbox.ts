import { readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ALLOWED_ENV = ["PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TZ", "SYSTEMROOT", "COMSPEC"] as const;

export type SandboxResult = {
  passed: boolean;
  exitCode: number | null;
  timedOut: boolean;
  output: string;
  directory: string;
};

export function buildChildEnv(parent: Record<string, string | undefined>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of ALLOWED_ENV) {
    const value = parent[key];
    if (value) env[key] = value;
  }
  return env;
}

/**
 * Runs `bun test` in a fresh temp directory.
 * Isolation is best-effort: unique cwd, an allowlisted environment (no API keys,
 * no proxy vars), and a hard timeout. It is not a VM, a seccomp jail, or a
 * network namespace. Hostile test code can still open sockets.
 *
 * The child is its own session. On timeout the whole process group and any
 * descendants are SIGKILLed, and the stdout/stderr reads are cancelled so a
 * grandchild cannot hold the pipes open until Bun's own test timeout.
 */
export async function runSandbox(options: {
  source: string;
  tests: string;
  timeoutMs?: number;
  parentEnv?: Record<string, string | undefined>;
}): Promise<SandboxResult> {
  const timeoutMs = options.timeoutMs ?? 8_000;
  const directory = await mkdtemp(join(tmpdir(), "ergo-fix-"));
  const childEnv = buildChildEnv(options.parentEnv ?? process.env);
  childEnv.TMPDIR = directory;
  const abort = new AbortController();
  let timedOut = false;
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  try {
    await writeFile(join(directory, "solution.ts"), options.source, "utf8");
    await writeFile(join(directory, "solution.test.ts"), options.tests, "utf8");
    proc = Bun.spawn(["bun", "test", "solution.test.ts"], {
      cwd: directory,
      env: childEnv,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
    });
    const spawned = proc;
    const stdoutP = readCapped(readablePipe(spawned.stdout), abort.signal);
    const stderrP = readCapped(readablePipe(spawned.stderr), abort.signal);
    const exitCode = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        timedOut = true;
        killProcessTree(spawned.pid);
        abort.abort();
        spawned.unref();
        const grace = setTimeout(() => resolve(spawned.exitCode), 400);
        void spawned.exited.then(
          (code) => {
            clearTimeout(grace);
            resolve(code);
          },
          () => {
            clearTimeout(grace);
            resolve(spawned.exitCode);
          },
        );
      }, timeoutMs);
      void spawned.exited.then(
        (code) => {
          clearTimeout(timer);
          resolve(code);
        },
        () => {
          clearTimeout(timer);
          resolve(spawned.exitCode);
        },
      );
    });
    const [stdout, stderr] = await Promise.race([
      Promise.all([stdoutP, stderrP]),
      delay(timedOut ? 200 : 8_000).then(() => ["", ""] as [string, string]),
    ]);
    return {
      passed: exitCode === 0 && !timedOut,
      exitCode,
      timedOut,
      output: `${stdout}${stderr}`.slice(0, 8_000),
      directory,
    };
  } finally {
    if (timedOut && proc) killProcessTree(proc.pid);
    await rm(directory, { recursive: true, force: true });
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function readablePipe(stream: unknown): ReadableStream<Uint8Array> | undefined {
  if (stream && typeof stream === "object" && "getReader" in stream) return stream as ReadableStream<Uint8Array>;
  return undefined;
}

async function readCapped(stream: ReadableStream<Uint8Array> | undefined, signal: AbortSignal, cap = 8_000): Promise<string> {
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
    // reader.cancel() rejects the in-flight read on timeout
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

function killProcessTree(pid: number): void {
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
