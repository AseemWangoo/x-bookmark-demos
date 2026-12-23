import { expect, test } from "bun:test";

import { PRESET_IDS, PRESETS, presetById } from "../shared/presets.ts";

test("all 7 presets exist and are non-empty", () => {
  expect(PRESET_IDS).toEqual(["ts", "py", "rs", "sql", "sh", "json", "prose"]);
  expect(PRESETS).toHaveLength(7);
  for (const id of PRESET_IDS) {
    const preset = presetById(id);
    expect(preset.source.trim().length).toBeGreaterThan(0);
    expect(preset.label.trim().length).toBeGreaterThan(0);
  }
  const prose = presetById("prose");
  expect(prose.label).toBe("Prose stress test");
  expect(prose.note).toContain("misreads ordinary words");
});
