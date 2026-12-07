import { readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Upstream Freehand allows 1–86400s. This desk clamps to a short hard cap. */
export const MAX_TIMEOUT_S = 30;
export const DEFAULT_TIMEOUT_S = 15;
export const HEAVY_TIMEOUT_S = 10;

const ALLOWED_ENV = ["PATH", "LANG", "LC_ALL", "TZ", "USER", "LOGNAME"] as const;

const DETACHED_PATTERNS: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bnohup\b/, reason: "nohup is refused; detached jobs cannot outlive the sandbox" },
  { pattern: /\bdisown\b/, reason: "disown is refused; detached jobs cannot outlive the sandbox" },
  { pattern: /\bsetsid\b/, reason: "setsid is refused; a new session would escape the process-group kill" },
  { pattern: /\bsystemd-run\b/, reason: "systemd-run is refused" },
  { pattern: /\bnsenter\b/, reason: "nsenter is refused" },
  { pattern: /\bunshare\b/, reason: "unshare is refused" },
  { pattern: /\b(umount|mount)\b/, reason: "mount is refused; the sandbox filesystem is fixed before the command runs" },
  { pattern: /(?<![&<>|])&(?![&>])/, reason: "background jobs are refused; a trailing & would try to outlive the command" },
];

const JAIL = `
set -eu
mount --make-rprivate /
mount -o remount,bind,ro /
mount --bind "$SANDBOX_DIR" "$SANDBOX_DIR"
mount -o remount,bind,rw "$SANDBOX_DIR"
cd "$SANDBOX_DIR"
exec bash -lc "$SANDBOX_CMD"
`.trim();

export type CommandResult = {
  exitCode: number | null;
  timedOut: boolean;
  cancelled: boolean;
  blocked: boolean;
  output: string;
};

export function detachedReason(command: string): string | null {
  for (const entry of DETACHED_PATTERNS) {
    if (entry.pattern.test(command)) return entry.reason;
  }
  return null;
}

export function clampTimeoutSeconds(requested: unknown, fixed?: number): { seconds: number; note: string | null } {
  if (fixed !== undefined) {
    return { seconds: fixed, note: `timeout fixed at ${fixed}s` };
  }
  const parsed = typeof requested === "number" ? requested : typeof requested === "string" ? Number(requested) : Number.NaN;
  if (!Number.isFinite(parsed)) return { seconds: DEFAULT_TIMEOUT_S, note: null };
  const floored = Math.floor(parsed);
  if (floored < 1) return { seconds: 1, note: "timeout_s clamped to 1s" };
  if (floored > MAX_TIMEOUT_S) return { seconds: MAX_TIMEOUT_S, note: `timeout_s clamped to ${MAX_TIMEOUT_S}s` };
  return { seconds: floored, note: null };
}

/** Allowlisted child environment. Inherited API keys, tokens, and proxies are dropped. */
export function buildChildEnv(parent: Record<string, string | undefined>, directory: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of ALLOWED_ENV) {
    const value = parent[key];
    if (value) env[key] = value;
  }
  env.HOME = directory;
  env.TMPDIR = directory;
  env.XDG_CACHE_HOME = directory;
  env.XDG_CONFIG_HOME = directory;
  env.TERM = "dumb";
  return env;
}

export class Sandbox {
  readonly directory: string;
  private disposed = false;

  private constructor(directory: string) {
    this.directory = directory;
  }

  static async create(files: Record<string, string>): Promise<Sandbox> {
    const directory = await mkdtemp(join(tmpdir(), "freehand-meter-"));
    const sandbox = new Sandbox(directory);
    for (const [name, contents] of Object.entries(files)) {
      if (name.includes("/") || name.includes("\\") || name.startsWith(".")) {
        throw new Error(`sandbox seed path refused: ${name}`);
      }
      await writeFile(join(directory, name), contents, "utf8");
    }
    return sandbox;
  }

  /**
   * Run one bash command inside this sandbox only.
   * Isolation is best-effort: a fresh temp directory, a user+mount namespace with the
   * host filesystem remounted read-only except that directory, an allowlisted environment,
   * a clamped timeout, and a process-group SIGKILL. It is not a VM or a seccomp jail.
   */
  async exec(command: string, options?: { timeoutS?: number; fixedTimeoutS?: number; signal?: AbortSignal; parentEnv?: Record<string, string | undefined> }): Promise<CommandResult> {
    if (this.disposed) {
      return { exitCode: null, timedOut: false, cancelled: false, blocked: true, output: "bash: sandbox already disposed; the command was not run" };
    }
    const trimmed = command.trim();
    if (!trimmed) {
      return { exitCode: null, timedOut: false, cancelled: false, blocked: true, output: "bash: empty command was not run" };
    }
    const blocked = detachedReason(trimmed);
    if (blocked) {
      return { exitCode: null, timedOut: false, cancelled: false, blocked: true, output: `bash: blocked: ${blocked}; the command was not run` };
    }
    const timeout = clampTimeoutSeconds(options?.timeoutS, options?.fixedTimeoutS);
    const timeoutMs = timeout.seconds * 1000;
    const childEnv = buildChildEnv(options?.parentEnv ?? process.env, this.directory);
    childEnv.SANDBOX_DIR = this.directory;
    childEnv.SANDBOX_CMD = trimmed;
    const prefix = timeout.note ? `${timeout.note}\n` : "";
    const abort = new AbortController();
    const onParentAbort = () => abort.abort();
    options?.signal?.addEventListener("abort", onParentAbort, { once: true });
    let proc: ReturnType<typeof Bun.spawn> | undefined;
    let timedOut = false;
    let cancelled = false;
    try {
      if (options?.signal?.aborted) {
        return { exitCode: null, timedOut: false, cancelled: true, blocked: false, output: `${prefix}bash: cancelled before start` };
      }
      proc = Bun.spawn(["unshare", "--user", "--mount", "--map-root-user", "--fork", "--kill-child", "--", "bash", "-c", JAIL], {
        cwd: this.directory,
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
        const onAbort = () => {
          if (timedOut) return;
          cancelled = true;
          clearTimeout(timer);
          killProcessTree(spawned.pid);
          abort.abort();
          resolve(spawned.exitCode);
        };
        if (options?.signal) {
          if (options.signal.aborted) onAbort();
          else options.signal.addEventListener("abort", onAbort, { once: true });
        }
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
      killProcessTree(spawned.pid);
      const [stdout, stderr] = await Promise.race([
        Promise.all([stdoutP, stderrP]),
        delay(timedOut || cancelled ? 200 : 1_500).then(() => {
          abort.abort();
          return ["", ""] as [string, string];
        }),
      ]);
      const combined = `${prefix}${stdout}${stderr}`.slice(0, 12_000);
      return {
        exitCode: timedOut || cancelled ? exitCode : exitCode,
        timedOut,
        cancelled,
        blocked: false,
        output: combined,
      };
    } finally {
      options?.signal?.removeEventListener("abort", onParentAbort);
      if (proc && (timedOut || cancelled)) killProcessTree(proc.pid);
    }
  }

  async readFile(name: string): Promise<string> {
    if (name.includes("/") || name.includes("\\")) throw new Error(`refused path: ${name}`);
    return readFileSync(join(this.directory, name), "utf8");
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    await rm(this.directory, { recursive: true, force: true });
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

async function readCapped(stream: ReadableStream<Uint8Array> | undefined, signal: AbortSignal, cap = 12_000): Promise<string> {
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
