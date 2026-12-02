import { describe, expect, test } from "bun:test";

import { costUsd, rateForProvider, tokensPerSecond } from "../shared/cost.ts";
import { FIXTURE_SOURCE, FIXTURE_TESTS, RECORDED_STEPS } from "../shared/fixture.ts";
import { STEP_CAP } from "../shared/types.ts";
import type { CompletionRequest, CompletionResult } from "../server/complete.ts";
import { createApp } from "../server/http.ts";
import type { CompletionClient } from "../server/loop.ts";
import type { RunView } from "../shared/types.ts";

const SECRET = "sk-or-http-secret-do-not-leak";
const BEARER = "aws-bearer-http-secret-do-not-leak";

describe("http", () => {
  test("/api/mode never returns a key and defaults to recorded", async () => {
    const app = createApp({
      env: { OPENROUTER_API_KEY: SECRET, AWS_BEARER_TOKEN_BEDROCK: BEARER, DEMO: "1" },
    });
    const response = await app.handle(new Request("http://127.0.0.1/api/mode"));
    const text = await response.text();
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(BEARER);
    expect(text).not.toContain("OPENROUTER_API_KEY");
    expect(text).not.toContain("AWS_BEARER_TOKEN_BEDROCK");
    const body = JSON.parse(text) as {
      defaultMode: string;
      banner: string;
      reasoningEffort: string;
      maxTokens: number;
      sdk: string;
      license: string;
      liveAvailable: boolean;
      demo: boolean;
    };
    expect(body.defaultMode).toBe("recorded");
    expect(body.banner).toBe("recorded demo mode");
    expect(body.reasoningEffort).toBe("medium");
    expect(body.maxTokens).toBeGreaterThanOrEqual(8192);
    expect(body.sdk).toBe("openai@7.65.0");
    expect(body.license).toContain("Amazon Ergo Open-Weights License");
    expect(body.liveAvailable).toBe(true);
    expect(body.demo).toBe(true);
  });

  test("recorded loop fails, then passes, with fixture cost and recorded tok/s", async () => {
    const app = createApp({ env: {} });
    const started = await post(app, {
      action: "start",
      source: FIXTURE_SOURCE,
      tests: FIXTURE_TESTS,
    });
    expect(started.mode).toBe("recorded");
    expect(started.banner).toBe("recorded demo mode");
    expect(started.baseline.passed).toBe(false);
    expect(started.steps).toHaveLength(0);

    const again = await app.handle(new Request(`http://127.0.0.1/api/run/${started.id}`));
    const reread = (await again.json()) as RunView;
    expect(reread.steps).toHaveLength(0);

    let view = started;
    for (let i = 0; i < RECORDED_STEPS.length; i += 1) {
      view = await post(app, { action: "step", runId: view.id });
      const step = view.steps[i];
      const spec = RECORDED_STEPS[i];
      expect(step?.metrics.label).toBe("recorded");
      expect(step?.metrics.rateAssumed).toBe(true);
      expect(step?.metrics.rateLabel).toContain("$1.00");
      expect(step?.metrics.rateLabel).toContain("$3.00");
      expect(step?.metrics.tokensPerSec).toBeCloseTo(tokensPerSecond(spec?.outputTokens ?? 0, spec?.generationMs ?? 1) ?? 0);
      expect(step?.metrics.costUsd).toBeCloseTo(
        costUsd(spec?.inputTokens ?? 0, spec?.outputTokens ?? 0, rateForProvider(undefined)),
      );
      expect(step?.metrics.tokensPerSec).not.toBe(400);
      expect(step?.metrics.tokensPerSec).not.toBe(2200);
      expect(step?.status).toBe(i === RECORDED_STEPS.length - 1 ? "tests_passed" : "tests_failed");
    }
    expect(view.status).toBe("passed");
    expect(view.source).toContain("value >= low && value <= high");
  });

  test("live without a key falls back to recorded and does not call the client", async () => {
    let calls = 0;
    const client: CompletionClient = {
      complete() {
        calls += 1;
        return Promise.reject(new Error("should not be called"));
      },
    };
    const app = createApp({ env: {}, client });
    const started = await post(app, {
      action: "start",
      mode: "live",
      source: FIXTURE_SOURCE,
      tests: FIXTURE_TESTS,
    });
    expect(started.mode).toBe("recorded");
    expect(started.fallback).toContain("OPENROUTER_API_KEY");
    expect(started.banner).toBe("recorded demo mode");
    const stepped = await post(app, { action: "step", runId: started.id });
    expect(calls).toBe(0);
    expect(stepped.mode).toBe("recorded");
    expect(stepped.steps[0]?.metrics.label).toBe("recorded");
  });

  test("live with a mocked client measures tok/s from usage and wall time", async () => {
    const calls: CompletionRequest[] = [];
    const diff = RECORDED_STEPS[0]?.diff ?? "";
    const client: CompletionClient = {
      complete(request) {
        calls.push(request);
        const result: CompletionResult = {
          content: `\`\`\`diff\n${diff}\n\`\`\``,
          reasoningText: "",
          inputTokens: 100,
          outputTokens: 50,
          reasoningTokens: 20,
          generationMs: 2_500,
          provider: "amazon-bedrock/us",
        };
        return Promise.resolve(result);
      },
    };
    const app = createApp({ env: { OPENROUTER_API_KEY: SECRET }, client });
    const started = await post(app, {
      action: "start",
      mode: "live",
      target: "openrouter",
      source: FIXTURE_SOURCE,
      tests: FIXTURE_TESTS,
    });
    expect(started.mode).toBe("live");
    const stepped = await post(app, { action: "step", runId: started.id });
    const text = JSON.stringify(stepped);
    expect(text).not.toContain(SECRET);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.effort).toBe("medium");
    expect(calls[0]?.maxTokens).toBeGreaterThanOrEqual(8192);
    expect(calls[0]?.target).toBe("openrouter");
    const step = stepped.steps[0];
    expect(step?.status).toBe("tests_failed");
    expect(step?.metrics.label).toBe("live");
    expect(step?.metrics.tokensPerSec).toBeCloseTo(20);
    expect(step?.metrics.rateAssumed).toBe(false);
    expect(step?.metrics.costUsd).toBeCloseTo(costUsd(100, 50, rateForProvider("amazon-bedrock/us")));
    expect(step?.metrics.rateLabel).toContain("$1.10");
    expect(step?.metrics.rateLabel).toContain("$3.30");
  });

  test("the loop stops at five steps", async () => {
    const calls: CompletionRequest[] = [];
    const client: CompletionClient = {
      complete(request) {
        calls.push(request);
        return Promise.resolve({
          content: "I cannot produce a diff.",
          reasoningText: "",
          inputTokens: 10,
          outputTokens: 8,
          reasoningTokens: 4,
          generationMs: 1_000,
        });
      },
    };
    const app = createApp({ env: { OPENROUTER_API_KEY: SECRET }, client });
    const started = await post(app, {
      action: "start",
      mode: "live",
      source: FIXTURE_SOURCE,
      tests: FIXTURE_TESTS,
    });
    let view = started;
    for (let i = 0; i < STEP_CAP + 1; i += 1) {
      view = await post(app, { action: "step", runId: started.id });
    }
    expect(calls).toHaveLength(STEP_CAP);
    expect(view.steps).toHaveLength(STEP_CAP);
    expect(view.status).toBe("capped");
    expect(view.steps.every((step) => step.status === "proposed")).toBe(true);
  });
});

async function post(app: ReturnType<typeof createApp>, body: unknown): Promise<RunView> {
  const response = await app.handle(
    new Request("http://127.0.0.1/api/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  const payload = (await response.json()) as RunView & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `status ${response.status}`);
  return payload;
}
