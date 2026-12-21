import { expect, test } from "bun:test";

import { SIMULATED_LABEL } from "../shared/labels.ts";
import { replayAt, simulatedFixture } from "../shared/simulated.ts";

test("simulated fixture is labeled hand-authored everywhere it produces UI state", () => {
  expect(simulatedFixture().label).toBe(SIMULATED_LABEL);
  const mid = replayAt(8000);
  expect(mid.label).toBe(SIMULATED_LABEL);
  expect(mid.cost.simulatedLabel).toBe(SIMULATED_LABEL);
  expect(mid.callouts.length).toBeGreaterThan(0);
  expect(mid.callouts.every((callout) => callout.label === SIMULATED_LABEL)).toBe(true);
  expect(mid.turns.length).toBeGreaterThan(0);
  expect(JSON.stringify(mid)).not.toContain("live GPT-Live-1.2");
  const end = replayAt(simulatedFixture().durationMs);
  expect(end.closed).toBe(true);
  expect(end.cost.source).toBe("usage");
  expect(end.cost.sourceNote).toBe("seconds from simulated usage events (hand-authored)");
});
