import { describe, expect, test } from "bun:test";

import { RECORDED_STEPS } from "../shared/fixture.ts";
import { applyUnifiedDiff, extractDiff } from "../shared/patch.ts";

describe("unified diff", () => {
  test("applies the recorded fixture patches in order", () => {
    let source = RECORDED_STEPS[0]?.before ?? "";
    for (const step of RECORDED_STEPS) {
      const applied = applyUnifiedDiff(source, step.diff);
      expect(applied.ok).toBe(true);
      if (applied.ok) {
        expect(applied.source).toBe(step.after);
        source = applied.source;
      }
    }
    expect(source).toContain("value >= low && value <= high");
  });

  test("rejects a hunk that does not match", () => {
    const result = applyUnifiedDiff("export const n = 1;\n", RECORDED_STEPS[0]?.diff ?? "");
    expect(result.ok).toBe(false);
  });

  test("extracts a fenced diff and ignores prose", () => {
    const fenced = `Here is the patch:\n\`\`\`diff\n${RECORDED_STEPS[0]?.diff}\n\`\`\`\nThanks.`;
    expect(extractDiff(fenced)).toContain("@@");
    expect(extractDiff("no patch here")).toBeUndefined();
  });
});
