import { describe, expect, test } from "bun:test";

import { runDesk } from "../server/run.ts";

describe("real oracles", () => {
  test(
    "buggy cart fails with a History line and fixed cart passes",
    async () => {
      const buggy = await runDesk("buggy", { sample: null });
      expect(buggy.fixture).toBe(true);
      expect(buggy.rules.some((rule) => rule.status === "fail" && (rule.smallestInput?.length ?? 0) > 0)).toBe(true);
      expect(buggy.gaps.sample).toBeNull();
      expect(buggy.gaps.provisional).toBe(true);
      expect(buggy.gaps.command).not.toContain("--sample");
      const fixed = await runDesk("fixed", { sample: null });
      expect(fixed.rules.every((rule) => rule.status === "pass")).toBe(true);
      expect(fixed.gaps.provisional).toBe(false);
      expect(fixed.gaps.summaryLine).toContain("killed");
      expect(fixed.gaps.doneLine).toContain("oracle-gaps: done completed");
      const judged = fixed.gaps.killed + fixed.gaps.gaps;
      expect(fixed.gaps.derivedKillRate).toBe(judged === 0 ? null : fixed.gaps.killed / judged);
    },
    { timeout: 60_000 },
  );
});
