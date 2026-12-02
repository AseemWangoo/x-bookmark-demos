import { existsSync } from "node:fs";
import { describe, expect, test } from "bun:test";

import { FIXTURE_SOURCE, FIXTURE_TESTS, RECORDED_STEPS } from "../shared/fixture.ts";
import { buildChildEnv, runSandbox } from "../server/sandbox.ts";

describe("sandbox", () => {
  test("the buggy fixture fails and the patched fixture passes", async () => {
    const buggy = await runSandbox({ source: FIXTURE_SOURCE, tests: FIXTURE_TESTS });
    expect(buggy.passed).toBe(false);
    expect(buggy.output).toContain("includes both endpoints");
    expect(existsSync(buggy.directory)).toBe(false);

    const fixed = RECORDED_STEPS.at(-1);
    expect(fixed).toBeDefined();
    const passed = await runSandbox({ source: fixed?.after ?? "", tests: FIXTURE_TESTS });
    expect(passed.passed).toBe(true);
    expect(passed.timedOut).toBe(false);
  });

  test("a hard timeout kills a long test", async () => {
    const started = performance.now();
    const result = await runSandbox({
      source: "export const ready = true;\n",
      tests: `import { test } from "bun:test";
test("hangs", async () => {
  const child = Bun.spawn(["sleep", "30"], { stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  await Promise.all([Bun.sleep(30_000), child.exited]);
});
`,
      timeoutMs: 700,
    });
    const elapsed = performance.now() - started;
    expect(result.timedOut).toBe(true);
    expect(result.passed).toBe(false);
    expect(elapsed).toBeLessThan(2_000);
  });

  test("the child cannot see OPENROUTER_API_KEY", async () => {
    const secret = "sk-or-sandbox-secret-do-not-leak";
    const bearer = "bedrock-bearer-do-not-leak";
    const env = buildChildEnv({
      ...process.env,
      OPENROUTER_API_KEY: secret,
      AWS_BEARER_TOKEN_BEDROCK: bearer,
      HTTP_PROXY: "http://127.0.0.1:9",
      HTTPS_PROXY: "http://127.0.0.1:9",
    });
    expect(env.OPENROUTER_API_KEY).toBeUndefined();
    expect(env.AWS_BEARER_TOKEN_BEDROCK).toBeUndefined();
    expect(env.HTTP_PROXY).toBeUndefined();
    const path = process.env.PATH;
    if (!path) throw new Error("PATH is required to spawn bun");
    expect(env.PATH).toBe(path);

    const result = await runSandbox({
      source: "export const marker = 1;\n",
      tests: `import { expect, test } from "bun:test";
test("env", () => {
  console.log("KEY=" + (process.env.OPENROUTER_API_KEY ?? "missing"));
  console.log("AWS=" + (process.env.AWS_BEARER_TOKEN_BEDROCK ?? "missing"));
  expect(process.env.OPENROUTER_API_KEY).toBeUndefined();
});
`,
      parentEnv: {
        ...process.env,
        OPENROUTER_API_KEY: secret,
        AWS_BEARER_TOKEN_BEDROCK: bearer,
        HTTP_PROXY: "http://127.0.0.1:9",
      },
    });
    expect(result.output).toContain("KEY=missing");
    expect(result.output).toContain("AWS=missing");
    expect(result.output).not.toContain(secret);
    expect(result.output).not.toContain(bearer);
    expect(result.passed).toBe(true);
  });
});
