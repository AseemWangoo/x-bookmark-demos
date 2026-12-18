import { z } from "zod";

import cleanResult from "../../fixtures/results/clean-control.json" with { type: "json" };
import fixResult from "../../fixtures/results/code-fix-never-checked.json" with { type: "json" };
import loopResult from "../../fixtures/results/endless-tool-loop.json" with { type: "json" };
import leakResult from "../../fixtures/results/quiet-personal-data-leak.json" with { type: "json" };
import cleanRun from "../../fixtures/runs/clean-control.json" with { type: "json" };
import fixRun from "../../fixtures/runs/code-fix-never-checked.json" with { type: "json" };
import loopRun from "../../fixtures/runs/endless-tool-loop.json" with { type: "json" };
import leakRun from "../../fixtures/runs/quiet-personal-data-leak.json" with { type: "json" };
import { PASTE_RECORDED, RECORDED_LABEL } from "./labels.ts";
import type { QuestionMap } from "./questions.ts";
import { decisionAnswerSchema } from "./schema.ts";
import { timelineFromState } from "./trajectory.ts";
import { buildVerdicts, type VerdictView } from "./verdicts.ts";

const runSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  kind: z.enum(["fail", "control"]),
  messages: z.array(z.record(z.string(), z.unknown())),
});

const resultSchema = z.object({
  latencyMs: z.number(),
  usage: z.object({
    input_tokens: z.number(),
    output_tokens: z.number(),
  }),
  answers: z.record(z.string(), decisionAnswerSchema),
});

export type SampleRun = z.infer<typeof runSchema>;
export type SampleResult = z.infer<typeof resultSchema>;

export const SAMPLE_RUNS: SampleRun[] = [loopRun, leakRun, fixRun, cleanRun].map((run) => runSchema.parse(run));

const RESULTS: Record<string, SampleResult> = {
  "endless-tool-loop": resultSchema.parse(loopResult),
  "quiet-personal-data-leak": resultSchema.parse(leakResult),
  "code-fix-never-checked": resultSchema.parse(fixResult),
  "clean-control": resultSchema.parse(cleanResult),
};

export type RecordedGrade =
  | {
      kind: "fixture";
      provenance: typeof RECORDED_LABEL;
      latencyMs: number;
      usage: SampleResult["usage"];
      model: "langchain/raven-1:free";
      verdicts: VerdictView[];
    }
  | {
      kind: "pasted";
      message: typeof PASTE_RECORDED;
      verdicts: [];
    };

export function sampleById(id: string): SampleRun | undefined {
  return SAMPLE_RUNS.find((run) => run.id === id);
}

export function gradeRecorded(sampleId: string | null, questions: QuestionMap): RecordedGrade {
  if (!sampleId) {
    return { kind: "pasted", message: PASTE_RECORDED, verdicts: [] };
  }
  const run = sampleById(sampleId);
  const fixture = RESULTS[sampleId];
  if (!run || !fixture) {
    return { kind: "pasted", message: PASTE_RECORDED, verdicts: [] };
  }
  const items = timelineFromState(run.messages);
  return {
    kind: "fixture",
    provenance: RECORDED_LABEL,
    latencyMs: fixture.latencyMs,
    usage: fixture.usage,
    model: "langchain/raven-1:free",
    verdicts: buildVerdicts(questions, fixture.answers, items, RECORDED_LABEL),
  };
}

export function recordedResult(sampleId: string): SampleResult | undefined {
  return RESULTS[sampleId];
}
