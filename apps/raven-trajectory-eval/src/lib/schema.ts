import { z } from "zod";

const evidenceSourceSchema = z.object({
  path: z.array(z.union([z.string(), z.number()])).optional(),
  message: z.number().optional(),
  block: z.union([z.number(), z.null()]).optional(),
  start: z.number().optional(),
  end: z.number().optional(),
});

const passageSchema = z.object({
  text: z.string(),
  score: z.number().optional(),
  start: z.number().optional(),
  end: z.number().optional(),
  sources: z.array(evidenceSourceSchema).optional(),
  native_sources: z.array(z.unknown()).optional(),
});

const noulAnswerSchema = z.object({
  type: z.literal("noul"),
  noul: z.number(),
  confidence: z.number().optional(),
  evidence: z.array(passageSchema).optional(),
});

const choiceAnswerSchema = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  probabilities: z.record(z.string(), z.number()).optional(),
  confidence: z.number().optional(),
  evidence: z.array(passageSchema).optional(),
});

const scoreAnswerSchema = z.object({
  type: z.literal("score"),
  score: z.number(),
  probabilities: z.record(z.string(), z.number()).optional(),
  legend: z.record(z.string(), z.string()).optional(),
  confidence: z.number().optional(),
  evidence: z.array(passageSchema).optional(),
});

const refusalAnswerSchema = z.object({
  type: z.literal("refusal"),
});

export const decisionAnswerSchema = z.discriminatedUnion("type", [
  noulAnswerSchema,
  choiceAnswerSchema,
  scoreAnswerSchema,
  refusalAnswerSchema,
]);

export const decisionsResponseSchema = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  provider: z.string().optional(),
  answers: z.record(z.string(), decisionAnswerSchema),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
      cost: z.number().optional(),
    })
    .optional(),
});

export type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;
export type DecisionsResponse = z.infer<typeof decisionsResponseSchema>;
export type Usage = NonNullable<DecisionsResponse["usage"]>;

export function parseDecisionsResponse(body: unknown): { ok: true; data: DecisionsResponse } | { ok: false; error: string } {
  const parsed = decisionsResponseSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Decisions response did not match the schema." };
  }
  return { ok: true, data: parsed.data };
}
