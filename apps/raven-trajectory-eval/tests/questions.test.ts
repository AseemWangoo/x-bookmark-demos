import { expect, test } from "bun:test";

import { PRESETS, presetQuestions, validateQuestions, type Question } from "../src/lib/questions.ts";

test("preset questions stay inside the documented limits", () => {
  const questions = presetQuestions();
  expect(Object.keys(questions)).toHaveLength(5);
  const validated = validateQuestions(questions);
  expect(validated.ok).toBe(true);
  expect(questions.failure_kind).toEqual(PRESETS.failure_kind);
  expect(questions.severity?.criteria).toHaveLength(5);
});

test("1 and 10 questions pass, 0 and 11 fail", () => {
  expect(validateQuestions(one("only")).ok).toBe(true);
  expect(validateQuestions(many(10)).ok).toBe(true);
  const empty = validateQuestions({});
  expect(empty.ok).toBe(false);
  const tooMany = validateQuestions(many(11));
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) expect(tooMany.error).toContain("10");
});

test("choice allows 2 to 16 options", () => {
  expect(validateQuestions({ pick: choice(2) }).ok).toBe(true);
  expect(validateQuestions({ pick: choice(16) }).ok).toBe(true);
  expect(validateQuestions({ pick: choice(1) }).ok).toBe(false);
  const tooMany = validateQuestions({ pick: choice(17) });
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) expect(tooMany.error).toContain("16");
});

test("score rubrics allow 2 to 10 levels", () => {
  expect(validateQuestions({ rank: score(2) }).ok).toBe(true);
  expect(validateQuestions({ rank: score(10) }).ok).toBe(true);
  expect(validateQuestions({ rank: score(1) }).ok).toBe(false);
  const tooMany = validateQuestions({ rank: score(11) });
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) expect(tooMany.error).toContain("10");
});

function one(id: string): Record<string, Question> {
  return { [id]: { type: "noul", instructions: "Is this a question?" } };
}

function many(count: number): Record<string, Question> {
  const questions: Record<string, Question> = {};
  for (let index = 0; index < count; index += 1) {
    questions[`q${index}`] = { type: "noul", instructions: `Question ${index}` };
  }
  return questions;
}

function choice(count: number): Question {
  const criteria: Record<string, string> = {};
  for (let index = 0; index < count; index += 1) criteria[`opt${index}`] = `Option ${index}`;
  return { type: "choice", instructions: "Pick one.", criteria };
}

function score(count: number): Question {
  return { type: "score", instructions: "Rate it.", criteria: Array.from({ length: count }, (_, index) => `Level ${index}`) };
}
