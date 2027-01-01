import { expect, test } from "bun:test";

import { median, summarize } from "../src/bench/stats.ts";

test("median of odd and even lists", () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 3, 2])).toBe(2.5);
});

test("summarize reports median min max", () => {
  const s = summarize([5, 1, 3]);
  expect(s.median).toBe(3);
  expect(s.min).toBe(1);
  expect(s.max).toBe(5);
});
