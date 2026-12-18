import { expect, test } from "bun:test";

import { codePointToUtf16Index, sliceByCodePoints } from "../src/lib/offsets.ts";

test("code-point offsets differ from UTF-16 indexes for emoji", () => {
  const text = "ab😀cd";
  expect(text.length).toBe(6);
  expect([...text].length).toBe(5);
  expect(sliceByCodePoints(text, 2, 3)).toBe("😀");
  expect(text.slice(2, 3)).not.toBe("😀");
  expect(sliceByCodePoints(text, 3, 5)).toBe("cd");
  expect(text.slice(3, 5)).not.toBe("cd");
  expect(codePointToUtf16Index(text, 3)).toBe(4);
});

test("offsets are half-open and a missing end stops at the last code point", () => {
  expect(sliceByCodePoints("héllo", 1, 3)).toBe("él");
  expect(sliceByCodePoints("héllo", 0, 0)).toBe("");
  expect(sliceByCodePoints("héllo", 0, 99)).toBe("héllo");
});
