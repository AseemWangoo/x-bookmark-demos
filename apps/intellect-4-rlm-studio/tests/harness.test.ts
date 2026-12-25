import { describe, expect, test } from "bun:test";

import { compactedTokenCount, estimateTokens, meterPercent, meterRatio } from "../shared/compaction.ts";
import { DEMO_BUDGET_TOKENS, LOOP_LIMITS, canCompact, canSpawn, checkLoopLimits, limitMessage } from "../shared/limits.ts";
import { parseToolArguments } from "../shared/tools.ts";
import { buildSubagentTree, treePhase } from "../shared/tree.ts";
import type { TraceEvent } from "../shared/trace.ts";
import { REPLAY_LABEL } from "../shared/labels.ts";

describe("tool argument validation", () => {
  test("accepts the three demo harness tools", () => {
    expect(parseToolArguments("run_python", { code: "print(1)" }).ok).toBe(true);
    expect(parseToolArguments("spawn_subagent", { task: "read memo", name: "east" }).ok).toBe(true);
    expect(parseToolArguments("compact_context", { summary: "notes so far" }).ok).toBe(true);
  });

  test("rejects missing or illegal arguments", () => {
    expect(parseToolArguments("run_python", {}).ok).toBe(false);
    expect(parseToolArguments("spawn_subagent", { task: "x", name: "1bad" }).ok).toBe(false);
    expect(parseToolArguments("compact_context", { summary: "" }).ok).toBe(false);
    expect(parseToolArguments("ipython", { code: "1" }).ok).toBe(false);
    expect(parseToolArguments("run_python", "not-json").ok).toBe(false);
  });
});

describe("loop limits", () => {
  const base = { steps: 0, depth: 0, subagents: 0, compactions: 0, startedAt: 1_000 };

  test("stops at max steps, depth, count, compactions, and timeout", () => {
    expect(checkLoopLimits({ ...base, steps: LOOP_LIMITS.maxSteps }, 1_000)).toBe("max_steps");
    expect(checkLoopLimits({ ...base, depth: LOOP_LIMITS.maxDepth + 1 }, 1_000)).toBe("max_depth");
    expect(checkLoopLimits({ ...base, subagents: LOOP_LIMITS.maxSubagents + 1 }, 1_000)).toBe("max_subagents");
    expect(checkLoopLimits({ ...base, compactions: LOOP_LIMITS.maxCompactions + 1 }, 1_000)).toBe("max_compactions");
    expect(checkLoopLimits(base, 1_000 + LOOP_LIMITS.overallTimeoutMs)).toBe("timeout");
    expect(canSpawn({ ...base, depth: 2 })).toBe("max_depth");
    expect(canSpawn({ ...base, subagents: LOOP_LIMITS.maxSubagents })).toBe("max_subagents");
    expect(canCompact({ ...base, compactions: LOOP_LIMITS.maxCompactions })).toBe("max_compactions");
    expect(limitMessage("max_depth")).toContain("depth");
  });
});

describe("compaction meter math", () => {
  test("estimates tokens and fills against the demo budget", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
    expect(meterRatio(0, DEMO_BUDGET_TOKENS)).toBe(0);
    expect(meterRatio(DEMO_BUDGET_TOKENS, DEMO_BUDGET_TOKENS)).toBe(1);
    expect(meterRatio(DEMO_BUDGET_TOKENS * 2, DEMO_BUDGET_TOKENS)).toBe(1);
    expect(meterPercent(1_200, 2_400)).toBe(50);
    const after = compactedTokenCount("system", "short handoff");
    expect(after).toBeLessThan(estimateTokens("system ".repeat(400)));
  });
});

describe("sub-agent tree build", () => {
  test("fans out on spawn and merges back on report", () => {
    const events: TraceEvent[] = [
      {
        type: "spawn",
        t: 1,
        label: REPLAY_LABEL,
        parentId: "root",
        childId: "a",
        name: "a",
        task: "one",
      },
      {
        type: "spawn",
        t: 2,
        label: REPLAY_LABEL,
        parentId: "root",
        childId: "b",
        name: "b",
        task: "two",
      },
    ];
    const fan = buildSubagentTree(events, REPLAY_LABEL);
    expect(fan.children).toHaveLength(2);
    expect(treePhase(fan)).toBe("fanout");
    events.push(
      { type: "merge", t: 3, label: REPLAY_LABEL, childId: "a", parentId: "root", result: "A done" },
      { type: "merge", t: 4, label: REPLAY_LABEL, childId: "b", parentId: "root", result: "B done" },
    );
    const merged = buildSubagentTree(events, REPLAY_LABEL);
    expect(treePhase(merged)).toBe("merged");
    expect(merged.children.every((child) => child.status === "merged")).toBe(true);
  });
});
