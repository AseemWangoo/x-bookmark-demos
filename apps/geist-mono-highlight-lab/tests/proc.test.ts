import { expect, test } from "bun:test";

import { killProcessGroup, readCapped } from "../scripts/proc.ts";

test("process-group kill cancels the stream read", async () => {
  const abort = new AbortController();
  const proc = Bun.spawn(["bash", "-c", "echo started; sleep 30 & wait"], {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    detached: true,
  });
  const stdout = proc.stdout;
  if (!stdout || typeof stdout === "number") throw new Error("expected a stdout pipe");
  const read = readCapped(stdout, abort.signal);
  const started = Date.now();
  await delay(150);
  killProcessGroup(proc.pid);
  abort.abort();
  const output = await read;
  const code = await Promise.race([
    proc.exited.then((value) => value ?? 0),
    delay(2_000).then(() => "hung" as const),
  ]);
  expect(output).toContain("started");
  expect(code).not.toBe("hung");
  expect(Date.now() - started).toBeLessThan(2_000);
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
