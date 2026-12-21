import { expect, test } from "bun:test";

import { estimateCost, perSecond } from "../shared/cost.ts";
import { BACKEND_COST_LABEL, COST_LABEL, SIMULATED_LABEL } from "../shared/labels.ts";

test("cost math bills audio and video per second from published rates", () => {
  expect(perSecond(0.05) * 60).toBeCloseTo(0.05);
  const audioOnly = estimateCost({
    usageSeconds: 60,
    localSeconds: 12,
    videoSharedSeconds: 0,
    simulated: false,
  });
  expect(audioOnly.totalUsd).toBeCloseTo(0.05);
  expect(audioOnly.source).toBe("usage");
  expect(audioOnly.pricingLabel).toBe(COST_LABEL);
  expect(audioOnly.backendLabel).toBe(BACKEND_COST_LABEL);

  const withVideo = estimateCost({
    usageSeconds: 60,
    localSeconds: 12,
    videoSharedSeconds: 60,
    simulated: false,
  });
  expect(withVideo.audioUsd).toBeCloseTo(0.05);
  expect(withVideo.videoUsd).toBeCloseTo(0.02);
  expect(withVideo.totalUsd).toBeCloseTo(0.07);

  const half = estimateCost({
    usageSeconds: 30,
    localSeconds: 0,
    videoSharedSeconds: 15,
    simulated: true,
  });
  expect(half.totalUsd).toBeCloseTo(0.03);
  expect(half.simulatedLabel).toBe(SIMULATED_LABEL);
  expect(half.sourceNote).toBe("seconds from simulated usage events (hand-authored)");
  expect(half.sourceNote).not.toContain("session.usage.updated");
});

test("local timer is used when usage seconds are missing", () => {
  const timed = estimateCost({
    usageSeconds: null,
    localSeconds: 10,
    videoSharedSeconds: 4,
    simulated: false,
  });
  expect(timed.source).toBe("timer");
  expect(timed.sourceNote).toContain("local timer");
  expect(timed.activeSeconds).toBe(10);
});
