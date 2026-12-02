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
  try {
    await writeFile(join(directory, "solution.ts"), options.source, "utf8");
    await writeFile(join(directory, "solution.test.ts"), options.tests, "utf8");
    const proc = Bun.spawn(["bun", "test", "solution.test.ts"], {
      cwd: directory,
      env: childEnv,
      stdout: "pipe",
      stderr: "pipe",
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill("SIGKILL");
    }, timeoutMs);
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    clearTimeout(timer);
    const output = `${stdout}${stderr}`.slice(0, 8_000);
    return {
      passed: exitCode === 0 && !timedOut,
      exitCode,
      timedOut,
      output,
      directory,
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
