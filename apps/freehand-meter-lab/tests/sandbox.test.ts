import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { buildChildEnv, clampTimeoutSeconds, detachedReason, Sandbox } from "../server/sandbox.ts";

describe("sandbox", () => {
  test("clamps timeouts and refuses detached jobs", () => {
    expect(clampTimeoutSeconds(undefined).seconds).toBe(15);
    expect(clampTimeoutSeconds(86400).seconds).toBe(30);
    expect(clampTimeoutSeconds(0).seconds).toBe(1);
    expect(clampTimeoutSeconds(12, 10)).toEqual({ seconds: 10, note: "timeout fixed at 10s" });
    expect(detachedReason("bun test fare.test.ts")).toBeNull();
    expect(detachedReason("echo out 2>&1")).toBeNull();
    expect(detachedReason("nohup sleep 30 >/dev/null 2>&1 &")).toMatch(/nohup|background/);
    expect(detachedReason("setsid sleep 30")).toMatch(/setsid/);
  });

  test("the child cannot see API keys", async () => {
    const secret = "gw-sandbox-secret-do-not-leak";
    const openai = "sk-openai-do-not-leak";
    const env = buildChildEnv(
      {
        ...process.env,
        AI_GATEWAY_API_KEY: secret,
        OPENAI_API_KEY: openai,
        AWS_SECRET_ACCESS_KEY: "aws-secret-do-not-leak",
        HTTP_PROXY: "http://127.0.0.1:9",
        HTTPS_PROXY: "http://127.0.0.1:9",
      },
      "/tmp/freehand-env",
    );
    expect(env.AI_GATEWAY_API_KEY).toBeUndefined();
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.HTTP_PROXY).toBeUndefined();
    expect(env.HOME).toBe("/tmp/freehand-env");
    const path = process.env.PATH;
    if (!path) throw new Error("PATH is required to spawn bun");
    expect(env.PATH).toBe(path);

    const sandbox = await Sandbox.create({ "note.txt": "seed\n" });
    try {
      const result = await sandbox.exec("printenv", {
        timeoutS: 10,
        parentEnv: {
          ...process.env,
          AI_GATEWAY_API_KEY: secret,
          OPENAI_API_KEY: openai,
          AWS_SECRET_ACCESS_KEY: "aws-secret-do-not-leak",
          HTTP_PROXY: "http://127.0.0.1:9",
        },
      });
      expect(result.blocked).toBe(false);
      expect(result.timedOut).toBe(false);
      expect(result.output).not.toContain(secret);
      expect(result.output).not.toContain(openai);
      expect(result.output).not.toContain("aws-secret-do-not-leak");
      expect(result.output).not.toContain("HTTP_PROXY");
    } finally {
      await sandbox.dispose();
    }
  });

  test("a command cannot write outside the temp dir", async () => {
    const outside = mkdtempSync(join(tmpdir(), "freehand-outside-"));
    const marker = join(outside, "pwned.txt");
    const sandbox = await Sandbox.create({ "note.txt": "seed\n" });
    try {
      const leaked = await sandbox.exec(`echo pwned > ${marker}`, { timeoutS: 10 });
      expect(existsSync(marker)).toBe(false);
      expect(leaked.output.toLowerCase()).toMatch(/read-only|denied|not permitted|blocked/);
      const kept = await sandbox.exec("echo inside > note.txt && cat note.txt", { timeoutS: 10 });
      expect(kept.exitCode).toBe(0);
      expect(kept.output).toContain("inside");
      expect(await sandbox.readFile("note.txt")).toContain("inside");
    } finally {
      await sandbox.dispose();
    }
  });

  test("a hanging child is killed before the test timeout", async () => {
    const sandbox = await Sandbox.create({});
    const started = performance.now();
    try {
      const result = await sandbox.exec("sleep 30", { timeoutS: 1 });
      const elapsed = performance.now() - started;
      expect(result.timedOut).toBe(true);
      expect(result.blocked).toBe(false);
      expect(elapsed).toBeLessThan(3_000);
    } finally {
      await sandbox.dispose();
    }
  });

  test("nohup is not started", async () => {
    const sandbox = await Sandbox.create({});
    try {
      const result = await sandbox.exec("nohup sleep 40 >/dev/null 2>&1 &", { timeoutS: 5 });
      expect(result.blocked).toBe(true);
      expect(result.output).toMatch(/not run/);
    } finally {
      await sandbox.dispose();
    }
  });
});
