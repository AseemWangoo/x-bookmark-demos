import { expect, test } from "bun:test";

import { CLAIMS } from "../src/lib/claims.ts";
import { CLAIM_TAG, RECORDED_LABEL } from "../src/lib/labels.ts";
import { presetQuestions } from "../src/lib/questions.ts";
import { SAMPLE_RUNS, gradeRecorded } from "../src/lib/recorded.ts";

test("recorded sample grades are labeled hand-authored fixtures", () => {
  for (const run of SAMPLE_RUNS) {
    const grade = gradeRecorded(run.id, presetQuestions());
    expect(grade.kind).toBe("fixture");
    if (grade.kind !== "fixture") continue;
    expect(grade.provenance).toBe(RECORDED_LABEL);
    expect(grade.latencyMs).toBeGreaterThan(0);
    expect(grade.usage.input_tokens).toBeGreaterThan(0);
    expect(grade.verdicts.length).toBe(5);
    for (const verdict of grade.verdicts) {
      expect(verdict.provenance).toBe(RECORDED_LABEL);
      for (const chip of verdict.chips) expect(chip.provenance).toBe(RECORDED_LABEL);
    }
  }
});

test("a pasted run in recorded mode invents no verdicts", () => {
  const grade = gradeRecorded(null, presetQuestions());
  expect(grade.kind).toBe("pasted");
  if (grade.kind !== "pasted") return;
  expect(grade.message).toContain("pasted");
  expect(grade.message.toLowerCase()).toContain("not invented");
  expect(grade.verdicts).toEqual([]);
  expect(JSON.stringify(grade)).not.toContain("noul");
  expect(JSON.stringify(grade)).not.toContain(RECORDED_LABEL);
});

test("cost claims are tagged LangChain claim and do not include a 0.5s latency", () => {
  const labels = CLAIMS.map((claim) => claim.label);
  expect(labels).toContain("77.3 vs Opus 5.5 85.3");
  expect(labels).toContain("$1.14 vs $497 per 1,000 trajectories");
  expect(labels).toContain("90% of Opus 5.5's accuracy at 450x lower cost");
  expect(labels).toContain("5M tokens");
  for (const claim of CLAIMS) {
    expect(claim.tag).toBe(CLAIM_TAG);
    expect(claim.source.startsWith("https://")).toBe(true);
    expect(`${claim.label} ${claim.detail}`.toLowerCase()).not.toContain("0.5");
  }
});
