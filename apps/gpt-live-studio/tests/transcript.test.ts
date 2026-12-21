import { expect, test } from "bun:test";

import { groupTranscriptDeltas } from "../shared/transcript.ts";

test("transcript deltas group by speaker and keep overlapping turns growing", () => {
  const turns = groupTranscriptDeltas([
    { speaker: "caller", delta: "Who owns ", start_ms: 600, end_ms: 900 },
    { speaker: "caller", delta: "the API gateway?", start_ms: 900, end_ms: 1400 },
    { speaker: "assistant", delta: "The platform team.", start_ms: 2000, end_ms: 2600 },
    { speaker: "caller", delta: "What does ", start_ms: 5400, end_ms: 5700 },
    { speaker: "assistant", delta: "Sure.", start_ms: 5600, end_ms: 5900 },
    { speaker: "caller", delta: "billing-api talk to?", start_ms: 5900, end_ms: 6500 },
  ]);
  expect(turns).toHaveLength(4);
  expect(turns[0]?.text).toBe("Who owns the API gateway?");
  expect(turns[1]?.speaker).toBe("assistant");
  expect(turns[2]?.text).toBe("What does billing-api talk to?");
  expect(turns[3]?.text).toBe("Sure.");
});
