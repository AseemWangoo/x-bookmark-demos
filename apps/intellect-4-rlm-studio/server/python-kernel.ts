import { join } from "node:path";

import { KERNEL_OUTPUT_CAP, KERNEL_TIMEOUT_MS } from "../shared/limits.ts";
import type { KernelExecResult } from "../shared/js-kernel.ts";
import { killProcessGroup, processAlive, readCapped, readablePipe } from "./proc.ts";

type WorkerReply = {
  id?: string;
  ok?: boolean;
  stdout?: string;
  stderr?: string;
  error?: string | null;
  variables?: Array<{ name: string; type: string; repr: string }>;
};

export class PythonKernel {
  readonly pid: number;
  private readonly proc: ReturnType<typeof Bun.spawn>;
  private readonly stdin: { write: (chunk: string) => void; flush?: () => void };
  private buffer = "";
  private pending: {
    id: string;
    resolve: (value: WorkerReply) => void;
    reject: (error: Error) => void;
  } | null = null;
  private closed = false;
  private readonly abort = new AbortController();

  private constructor(proc: ReturnType<typeof Bun.spawn>) {
    this.proc = proc;
    this.pid = proc.pid;
    const stdin = proc.stdin;
    if (!stdin || typeof stdin === "number") {
      throw new Error("kernel stdin is not writable");
    }
    this.stdin = stdin;
    void this.pump();
  }

  static async start(samplesDir: string): Promise<PythonKernel> {
    const worker = join(import.meta.dir, "kernel_worker.py");
    const proc = Bun.spawn(["python3", "-u", worker], {
      cwd: samplesDir,
      env: {
        PATH: process.env.PATH ?? "/usr/bin",
        HOME: process.env.HOME ?? "/tmp",
        LANG: "C.UTF-8",
        RLM_SAMPLES: samplesDir,
        PYTHONDONTWRITEBYTECODE: "1",
      },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
    });
    return new PythonKernel(proc);
  }

  alive(): boolean {
    return !this.closed && processAlive(this.pid);
  }

  async exec(code: string, timeoutMs = KERNEL_TIMEOUT_MS): Promise<KernelExecResult> {
    const started = Date.now();
    try {
      const reply = await this.request({ op: "exec", code }, timeoutMs);
      return {
        stdout: (reply.stdout ?? "").slice(0, KERNEL_OUTPUT_CAP),
        stderr: (reply.stderr ?? "").slice(0, KERNEL_OUTPUT_CAP),
        error: reply.error ?? null,
        durationMs: Math.max(0, Date.now() - started),
        variables: reply.variables ?? [],
        timedOut: false,
        kernelKind: "python",
      };
    } catch (caught) {
      const timedOut = caught instanceof Error && caught.message === "timeout";
      if (timedOut) this.kill();
      return {
        stdout: "",
        stderr: timedOut ? "kernel timeout" : String(caught),
        error: timedOut ? "kernel timeout" : String(caught),
        durationMs: Math.max(0, Date.now() - started),
        variables: [],
        timedOut,
        kernelKind: "python",
      };
    }
  }

  async snapshot(): Promise<Array<{ name: string; type: string; repr: string }>> {
    const reply = await this.request({ op: "snapshot" }, KERNEL_TIMEOUT_MS);
    return reply.variables ?? [];
  }

  kill(): void {
    if (this.closed) return;
    this.closed = true;
    this.abort.abort();
    killProcessGroup(this.pid);
    try {
      this.proc.kill();
    } catch {
      // already gone
    }
    if (this.pending) {
      this.pending.reject(new Error("kernel killed"));
      this.pending = null;
    }
  }

  private async request(body: Record<string, unknown>, timeoutMs: number): Promise<WorkerReply> {
    if (this.closed) throw new Error("kernel is closed");
    const id = crypto.randomUUID();
    const payload = `${JSON.stringify({ id, ...body })}\n`;
    const reply = new Promise<WorkerReply>((resolve, reject) => {
      this.pending = { id, resolve, reject };
    });
    this.stdin.write(payload);
    this.stdin.flush?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        reply,
        new Promise<WorkerReply>((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async pump(): Promise<void> {
    const stdout = readablePipe(this.proc.stdout);
    if (!stdout) return;
    const reader = stdout.getReader();
    const decoder = new TextDecoder();
    const cancel = () => {
      void reader.cancel().catch(() => undefined);
    };
    this.abort.signal.addEventListener("abort", cancel, { once: true });
    try {
      while (!this.closed) {
        const next = await reader.read();
        if (next.done) break;
        this.buffer += decoder.decode(next.value, { stream: true });
        this.drain();
      }
    } catch {
      // cancelled on kill
    } finally {
      this.abort.signal.removeEventListener("abort", cancel);
    }
    void readCapped(readablePipe(this.proc.stderr), this.abort.signal, KERNEL_OUTPUT_CAP);
  }

  private drain(): void {
    while (true) {
      const index = this.buffer.indexOf("\n");
      if (index < 0) return;
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 1);
      if (!line.trim() || !this.pending) continue;
      try {
        const parsed = JSON.parse(line) as WorkerReply;
        if (parsed.id && parsed.id !== this.pending.id) continue;
        const current = this.pending;
        this.pending = null;
        current.resolve(parsed);
      } catch (caught) {
        const current = this.pending;
        this.pending = null;
        current?.reject(caught instanceof Error ? caught : new Error(String(caught)));
      }
    }
  }
}

export async function pythonAvailable(): Promise<boolean> {
  try {
    const proc = Bun.spawn(["python3", "--version"], { stdout: "pipe", stderr: "pipe" });
    const code = await proc.exited;
    return code === 0;
  } catch {
    return false;
  }
}
