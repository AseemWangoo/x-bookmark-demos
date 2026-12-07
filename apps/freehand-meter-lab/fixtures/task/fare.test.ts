import { expect, test } from "bun:test";

import { fare } from "./fare.ts";

test("a short weekday trip includes the base fare and rounds up", () => {
  expect(fare(1.1, false)).toBe(6);
});

test("zero kilometers is the base fare", () => {
  expect(fare(0, false)).toBe(3);
});

test("a short night trip still adds the night fee", () => {
  expect(fare(1.1, true)).toBe(10);
});

test("negative distance is rejected", () => {
  expect(() => fare(-1, false)).toThrow("kilometers");
});
