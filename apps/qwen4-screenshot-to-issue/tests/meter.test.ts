import { describe, expect, test } from "bun:test";

import { measureLiveMeter } from "../shared/meter.ts";

describe("measureLiveMeter", () => {
  test("TTFT is wall clock to the first content token and tok/s uses the reported counter", () => {
    const meter = measureLiveMeter({
      startedAtMs: 1_000,
      firstContentAtMs: 1_480,
      finishedAtMs: 3_140,
      outputTokens: 143,
      streamedChars: 900,
      counter: "eval_count",
      reasoning: "low",
      provider: "ollama",
      model: "qwen4:35b-a3b",
    });
    expect(meter.ttftMs).toBe(480);
    expect(meter.elapsedMs).toBe(2140);
    expect(meter.tokensPerSec).toBe(86.1);
    expect(meter.source).toBe("usage");
    expect(meter.counter).toBe("eval_count");
    expect(meter.outputTokens).toBe(143);
  });

  test("completion_tokens is the OpenRouter counter", () => {
    const meter = measureLiveMeter({
      startedAtMs: 0,
      firstContentAtMs: 200,
      finishedAtMs: 1_200,
      outputTokens: 50,
      streamedChars: 10,
      counter: "completion_tokens",
      reasoning: "off",
      provider: "openrouter",
      model: "qwen/qwen4-35b-a3b",
    });
    expect(meter.tokensPerSec).toBe(50);
    expect(meter.source).toBe("usage");
    expect(meter.counter).toBe("completion_tokens");
    expect(meter.reasoning).toBe("off");
  });

  test("a missing counter is labeled estimate from characters", () => {
    const meter = measureLiveMeter({
      startedAtMs: 0,
      firstContentAtMs: 100,
      finishedAtMs: 1_100,
      outputTokens: null,
      streamedChars: 40,
      counter: null,
      reasoning: "low",
      provider: "ollama",
      model: "qwen4:35b-a3b",
    });
    expect(meter.source).toBe("estimate");
    expect(meter.counter).toBe("char/4 estimate");
    expect(meter.tokensPerSec).toBe(10);
    expect(meter.outputTokens).toBeNull();
  });

  test("does not divide by a zero generation window", () => {
    const meter = measureLiveMeter({
      startedAtMs: 5,
      firstContentAtMs: 5,
      finishedAtMs: 5,
      outputTokens: 20,
      streamedChars: 80,
      counter: "completion_tokens",
      reasoning: "low",
      provider: "openrouter",
      model: "qwen/qwen4-35b-a3b",
    });
    expect(meter.tokensPerSec).toBeNull();
    expect(meter.source).toBe("estimate");
    expect(meter.counter).toBe("generation window was 0ms");
  });

  test("no content token leaves TTFT empty", () => {
    const meter = measureLiveMeter({
      startedAtMs: 0,
      firstContentAtMs: null,
      finishedAtMs: 300,
      outputTokens: null,
      streamedChars: 0,
      counter: null,
      reasoning: "low",
      provider: "ollama",
      model: "qwen4:35b-a3b",
    });
    expect(meter.ttftMs).toBeNull();
    expect(meter.elapsedMs).toBe(300);
    expect(meter.source).toBe("estimate");
    expect(meter.counter).toBe("missing usage");
  });
});
