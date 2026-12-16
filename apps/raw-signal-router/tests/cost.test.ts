import { expect, test } from "bun:test";

import { recordedHit, SAMPLES } from "../fixtures/catalog.ts";
import { paidTierCost } from "../shared/cost.ts";
import { COST_LABEL, INPUT_USD_PER_MILLION, OUTPUT_COST_LABEL } from "../shared/labels.ts";

test("paid-tier cost is input tokens times $0.10 per million, and output is $0", () => {
  expect(INPUT_USD_PER_MILLION).toBe(0.1);
  const million = paidTierCost(1_000_000, 500);
  expect(million.inputCostUsd).toBeCloseTo(0.1);
  expect(million.outputCostUsd).toBe(0);
  expect(million.totalCostUsd).toBeCloseTo(0.1);

  const small = paidTierCost(2_500, 0);
  expect(small.inputCostUsd).toBeCloseTo(0.00025);
  expect(small.outputCostUsd).toBe(0);
  expect(small.totalCostUsd).toBe(small.inputCostUsd);

  const none = paidTierCost(0, 999);
  expect(none.outputCostUsd).toBe(0);
  expect(none.totalCostUsd).toBe(0);
});

test("recorded fixtures bill output at $0", () => {
  for (const sample of SAMPLES) {
    const hit = recordedHit(sample);
    expect(hit.usage.totalOutputTokens).toBe(0);
    expect(hit.outputCostUsd).toBe(0);
    expect(hit.costUsd).toBeCloseTo((sample.inputTokens * 0.1) / 1_000_000);
    expect(hit.costLabel).toBe(COST_LABEL);
    expect(hit.outputCostLabel).toBe(OUTPUT_COST_LABEL);
  }
});
