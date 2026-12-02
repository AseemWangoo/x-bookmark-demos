import { applyUnifiedDiff } from "./patch.ts";

export const FIXTURE_LABEL = "Hand-authored fixture bug (exclusive range). Not a live Ergo transcript.";

export const FIXTURE_SOURCE = `export function countInRange(values: number[], low: number, high: number): number {
  let count = 0;
  for (const value of values) {
    if (value > low && value < high) count += 1;
  }
  return count;
}
`;

export const FIXTURE_TESTS = `import { describe, expect, test } from "bun:test";
import { countInRange } from "./solution.ts";

describe("countInRange", () => {
  test("includes both endpoints", () => {
    expect(countInRange([1, 2, 3, 4], 1, 4)).toBe(4);
  });

  test("excludes values outside the range", () => {
    expect(countInRange([0, 5, 9], 1, 4)).toBe(0);
  });

  test("empty input is zero", () => {
    expect(countInRange([], 0, 10)).toBe(0);
  });
});
`;

const ORIGINAL_LINE = "    if (value > low && value < high) count += 1;";
const LOW_ONLY_LINE = "    if (value >= low && value < high) count += 1;";
const HIGH_ONLY_LINE = "    if (value > low && value <= high) count += 1;";
const BOTH_LINE = "    if (value >= low && value <= high) count += 1;";

type StepSpec = {
  from: string;
  to: string;
  explanation: string;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  generationMs: number;
};

const STEP_SPECS: StepSpec[] = [
  {
    from: ORIGINAL_LINE,
    to: LOW_ONLY_LINE,
    explanation: "Fixture step 1: include the low endpoint only. The high endpoint stays exclusive, so the tests still fail.",
    inputTokens: 640,
    outputTokens: 380,
    reasoningTokens: 210,
    generationMs: 21_000,
  },
  {
    from: LOW_ONLY_LINE,
    to: HIGH_ONLY_LINE,
    explanation: "Fixture step 2: include the high endpoint and drop the low endpoint again. The tests still fail.",
    inputTokens: 910,
    outputTokens: 420,
    reasoningTokens: 250,
    generationMs: 19_000,
  },
  {
    from: HIGH_ONLY_LINE,
    to: BOTH_LINE,
    explanation: "Fixture step 3: include both endpoints. The local tests pass.",
    inputTokens: 1040,
    outputTokens: 510,
    reasoningTokens: 300,
    generationMs: 24_000,
  },
];

export type RecordedStep = StepSpec & {
  diff: string;
  before: string;
  after: string;
};

function replaceLineDiff(before: string, from: string, to: string): string {
  const lines = before.endsWith("\n") ? before.slice(0, -1).split("\n") : before.split("\n");
  const index = lines.indexOf(from);
  if (index < 0) throw new Error("fixture line missing");
  const body = lines.flatMap((line, lineIndex) => (lineIndex === index ? [`-${line}`, `+${to}`] : [` ${line}`]));
  return ["--- a/solution.ts", "+++ b/solution.ts", `@@ -1,${lines.length} +1,${lines.length} @@`, ...body].join("\n");
}

function buildRecordedSteps(): RecordedStep[] {
  let cursor = FIXTURE_SOURCE;
  return STEP_SPECS.map((spec) => {
    const diff = replaceLineDiff(cursor, spec.from, spec.to);
    const applied = applyUnifiedDiff(cursor, diff);
    if (!applied.ok) throw new Error(applied.error);
    const step: RecordedStep = { ...spec, diff, before: cursor, after: applied.source };
    cursor = applied.source;
    return step;
  });
}

export const RECORDED_STEPS: RecordedStep[] = buildRecordedSteps();
