import { join } from "node:path";

import { JsKernel, type KernelExecResult } from "../shared/js-kernel.ts";
import { KERNEL_LABEL, SIMULATED_KERNEL_LABEL } from "../shared/labels.ts";
import { KERNEL_TIMEOUT_MS } from "../shared/limits.ts";
import { PythonKernel, pythonAvailable } from "./python-kernel.ts";

type Session =
  | { kind: "python"; kernel: PythonKernel }
  | { kind: "javascript"; kernel: JsKernel };

const sessions = new Map<string, Session>();
let pythonReady: boolean | null = null;

export function samplesDir(): string {
  return join(import.meta.dir, "..", "samples");
}

export async function kernelMode(): Promise<{ python: boolean; kernelLabel: string; kernelKind: "python" | "javascript" }> {
  if (pythonReady === null) pythonReady = await pythonAvailable();
  if (pythonReady) {
    return { python: true, kernelLabel: KERNEL_LABEL, kernelKind: "python" };
  }
  return { python: false, kernelLabel: SIMULATED_KERNEL_LABEL, kernelKind: "javascript" };
}

export async function execInSession(
  sessionId: string,
  code: string,
  timeoutMs = KERNEL_TIMEOUT_MS,
): Promise<KernelExecResult & { kernelLabel: string }> {
  const mode = await kernelMode();
  let session = sessions.get(sessionId);
  if (!session) {
    session = await createSession(mode.python);
    sessions.set(sessionId, session);
  }
  if (session.kind === "python") {
    const result = await session.kernel.exec(code, timeoutMs);
    if (result.timedOut) {
      sessions.delete(sessionId);
    }
    return { ...result, kernelLabel: KERNEL_LABEL };
  }
  const result = await execJs(session.kernel, code, timeoutMs);
  return { ...result, kernelLabel: SIMULATED_KERNEL_LABEL };
}

export function killSession(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  if (session.kind === "python") session.kernel.kill();
  sessions.delete(sessionId);
}

export function killAllSessions(): void {
  for (const id of [...sessions.keys()]) killSession(id);
}

async function createSession(python: boolean): Promise<Session> {
  if (python) {
    return { kind: "python", kernel: await PythonKernel.start(samplesDir()) };
  }
  return { kind: "javascript", kernel: new JsKernel() };
}

async function execJs(kernel: JsKernel, code: string, timeoutMs: number): Promise<KernelExecResult> {
  const started = Date.now();
  const result = await Promise.race([
    Promise.resolve(kernel.exec(code)),
    delay(timeoutMs).then(
      (): KernelExecResult => ({
        stdout: "",
        stderr: "kernel timeout",
        error: "kernel timeout",
        durationMs: timeoutMs,
        variables: kernel.snapshot(),
        timedOut: true,
        kernelKind: "javascript",
      }),
    ),
  ]);
  return { ...result, durationMs: Math.max(result.durationMs, Date.now() - started) };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
