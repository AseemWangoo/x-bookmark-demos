import { expect, test } from "bun:test";

import { extractPipe } from "../shared/extract.ts";

test("keeps a bare script", () => {
  const script = 'units("mm")\nflange = cyl(20, 8)';
  expect(extractPipe(script)).toBe(script);
});

test("strips a fence and leading prose", () => {
  const raw = "Here is the part:\n```sculta\nunits(\"mm\")\nspacer = cyl(12, 10)\n```";
  expect(extractPipe(raw)).toBe('units("mm")\nspacer = cyl(12, 10)');
});

test("rejects an empty reply", () => {
  expect(() => extractPipe("   ")).toThrow("no Sculta-Pipe");
});
