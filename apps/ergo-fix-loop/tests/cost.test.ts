import { describe, expect, test } from "bun:test";

import {
  billedOutputTokens,
  costUsd,
  rateForProvider,
  tokensPerSecond,
} from "../shared/cost.ts";
import { recordedMetrics } from "../server/recorded.ts";
import { RECORDED_STEPS } from "../shared/fixture.ts";

describe("cost", () => {
  test("unknown provider uses the official $1 / $3 rate and says so", () => {
    const rate = rateForProvider(undefined);
    expect(rate.inputPerMillion).toBe(1);
    expect(rate.outputPerMillion).toBe(3);
    expect(rate.assumed).toBe(true);
    expect(rate.label).toContain("$1.00");
    expect(rate.label).toContain("$3.00");
    expect(costUsd(640, 380, rate)).toBeCloseTo(640 / 1_000_000 + (380 / 1_000_000) * 3);
  });

  test("US Bedrock route uses $1.10 / $3.30", () => {
    const rate = rateForProvider("amazon-bedrock/us");
    expect(rate.inputPerMillion).toBe(1.1);
    expect(rate.outputPerMillion).toBe(3.3);
    expect(rate.assumed).toBe(false);
    expect(costUsd(1_000_000, 1_000_000, rate)).toBeCloseTo(4.4);
  });

  test("reasoning tokens are output and are not added twice", () => {
    expect(billedOutputTokens(100, 40)).toBe(100);
    expect(billedOutputTokens(0, 40)).toBe(40);
    const rate = rateForProvider("amazon-bedrock/global");
    expect(costUsd(0, billedOutputTokens(100, 40), rate)).toBeCloseTo(0.0003, 6);
    expect(costUsd(0, 140, rate)).toBeCloseTo(0.00042, 6);
  });

  test("recorded fixture tok/s is labeled recorded and is not an Amazon speed claim", () => {
    for (const step of RECORDED_STEPS) {
      const metrics = recordedMetrics(step);
      expect(metrics.label).toBe("recorded");
      expect(metrics.rateAssumed).toBe(true);
      expect(metrics.tokensPerSec).not.toBe(400);
      expect(metrics.tokensPerSec).not.toBe(2200);
      expect(metrics.tokensPerSec ?? 0).toBeLessThan(80);
      expect(metrics.costUsd).toBeCloseTo(costUsd(step.inputTokens, step.outputTokens, rateForProvider(undefined)));
    }
  });

  test("tokens per second uses output tokens over generation wall time", () => {
    expect(tokensPerSecond(50, 2500)).toBeCloseTo(20);
    expect(tokensPerSecond(10, 0)).toBeNull();
  });
});
