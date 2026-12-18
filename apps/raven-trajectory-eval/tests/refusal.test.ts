import { expect, test } from "bun:test";

import { interpretAnswer } from "../src/lib/answers.ts";
import { NOT_ANSWERED } from "../src/lib/labels.ts";
import { PRESETS, presetQuestions } from "../src/lib/questions.ts";
import { gradeRecorded } from "../src/lib/recorded.ts";
import type { Question } from "../src/lib/questions.ts";

const noul = PRESETS.stuck_in_loop;

test("a refusal, a missing answer, and an unknown type are not answered", () => {
  for (const raw of [undefined, { type: "refusal" }, { type: "box", box: {} }, { type: "noul" }]) {
    const verdict = interpretAnswer(raw, noul);
    expect(verdict.status).toBe("not_answered");
    expect(verdict.headline).toBe(NOT_ANSWERED);
    expect(verdict.headline.toLowerCase()).not.toContain("pass");
  }
});

test("a real noul answer is answered and is not a refusal", () => {
  const verdict = interpretAnswer({ type: "noul", noul: 0.22 }, noul);
  expect(verdict.status).toBe("answered");
  expect(verdict.headline).toBe("No · 0.22");
});

test("a recorded refusal stays not answered", () => {
  const questions: Record<string, Question> = {
    ...presetQuestions(),
    withheld: { type: "noul", instructions: "This fixture refuses." },
  };
  const grade = gradeRecorded("endless-tool-loop", questions);
  expect(grade.kind).toBe("fixture");
  if (grade.kind !== "fixture") return;
  const withheld = grade.verdicts.find((verdict) => verdict.questionId === "withheld");
  expect(withheld?.status).toBe("not_answered");
  expect(withheld?.headline).toBe(NOT_ANSWERED);
  expect(withheld?.chips).toEqual([]);
});
