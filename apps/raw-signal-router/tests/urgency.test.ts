import { expect, test } from "bun:test";

import { URGENCY_NOTE } from "../shared/labels.ts";
import { urgencyOnScale } from "../shared/urgency.ts";
import { recordedHit, SAMPLES } from "../fixtures/catalog.ts";

test("urgency on the desk is score + 1", () => {
  expect(urgencyOnScale(0)).toBe(1);
  expect(urgencyOnScale(4)).toBe(5);
  expect(urgencyOnScale(3.2)).toBeCloseTo(4.2);
});

test("every recorded fixture displays score + 1 and says why", () => {
  for (const sample of SAMPLES) {
    const hit = recordedHit(sample);
    expect(hit.answers.urgency.display).toBeCloseTo(hit.answers.urgency.score + 1);
    expect(hit.answers.urgency.display).toBeGreaterThanOrEqual(1);
    expect(hit.answers.urgency.display).toBeLessThanOrEqual(5);
    expect(hit.answers.urgency.displayNote).toBe(URGENCY_NOTE);
    expect(hit.answers.urgency.type).toBe("score");
  }
});
