import { GoogleGenAI, type GoogleGenAIRequestOptions } from "@google/genai";

import { paidTierCost } from "../shared/cost.ts";
import {
  COST_LABEL,
  LATENCY_MEASURED,
  LIVE_PROVENANCE,
  MODEL_ID,
  OUTPUT_COST_LABEL,
  URGENCY_NOTE,
} from "../shared/labels.ts";
import type { BlockType } from "../shared/mime.ts";
import { QUEUES, urgencyLegend, type Queue } from "../shared/questions.ts";
import type { AnswersView, DecideHit, UsageView } from "../shared/types.ts";
import { urgencyOnScale } from "../shared/urgency.ts";
import { buildDecisionRequest } from "./route.ts";

const LIVE_TIMEOUT_MS = 60_000;

export type DecisionRequest = ReturnType<typeof buildDecisionRequest>;

export type DecisionsCaller = {
  create: (body: DecisionRequest, options?: GoogleGenAIRequestOptions) => Promise<unknown>;
};

export function geminiClientOptions(apiKey: string): { apiKey: string; apiVersion: "v1beta" } {
  return { apiKey, apiVersion: "v1beta" };
}

export function createDecisionsCaller(apiKey: string): DecisionsCaller {
  const ai = new GoogleGenAI(geminiClientOptions(apiKey));
  return {
    create: (body, options) => ai.decisions.create(body, options),
  };
}

export async function callDecision(
  caller: DecisionsCaller,
  input: { block: BlockType; data: string; mimeType: string; name: string; signal?: AbortSignal },
): Promise<DecideHit> {
  const started = performance.now();
  const request = buildDecisionRequest({
    block: input.block,
    data: input.data,
    mimeType: input.mimeType,
  });
  const timeout = AbortSignal.timeout(LIVE_TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const raw = await caller.create(request, { signal, timeout_ms: LIVE_TIMEOUT_MS });
  const latencyMs = Math.round(performance.now() - started);
  const answers = readAnswers(raw);
  const usage = readUsage(raw);
  const cost = paidTierCost(usage.totalInputTokens, usage.totalOutputTokens);
  return {
    ok: true,
    mode: "live",
    provenance: LIVE_PROVENANCE,
    model: MODEL_ID,
    fallback: null,
    file: { name: input.name, mime: input.mimeType, blockType: input.block },
    answers,
    usage,
    latencyMs,
    latencyLabel: LATENCY_MEASURED,
    inputCostUsd: cost.inputCostUsd,
    outputCostUsd: 0,
    costUsd: cost.totalCostUsd,
    costLabel: COST_LABEL,
    outputCostLabel: OUTPUT_COST_LABEL,
  };
}

function readAnswers(raw: unknown): AnswersView {
  const root = asRecord(raw);
  const answers = asRecord(root?.answers);
  if (!answers) throw new Error("Decision response had no answers.");
  return {
    queue: readQueue(answers.queue),
    needs_human: readNoul(answers.needs_human),
    urgency: readUrgency(answers.urgency),
  };
}

function readQueue(value: unknown): AnswersView["queue"] {
  const answer = asRecord(value);
  if (answer?.type !== "choice" || typeof answer.choice !== "string" || !isQueue(answer.choice)) {
    throw new Error("Queue answer was not a choice over billing, bug, sales, and spam.");
  }
  const probabilities = readProbabilityMap(answer.probabilities, QUEUES);
  const confidence = readConfidence(answer.confidence);
  return { type: "choice", choice: answer.choice, probabilities, confidence };
}

function readNoul(value: unknown): AnswersView["needs_human"] {
  const answer = asRecord(value);
  if (answer?.type !== "noul" || typeof answer.noul !== "number") {
    throw new Error("needs_human answer was not a noul score.");
  }
  const confidence = readConfidence(answer.confidence);
  return {
    type: "noul",
    noul: answer.noul,
    confidence,
    yes: answer.noul >= 0.5,
  };
}

function readUrgency(value: unknown): AnswersView["urgency"] {
  const answer = asRecord(value);
  if (answer?.type !== "score" || typeof answer.score !== "number") {
    throw new Error("Urgency answer was not a score.");
  }
  const probabilities = readIndexedProbabilities(answer.probabilities);
  const legend = readLegend(answer.legend);
  return {
    type: "score",
    score: answer.score,
    display: urgencyOnScale(answer.score),
    displayNote: URGENCY_NOTE,
    probabilities,
    legend,
    confidence: readConfidence(answer.confidence),
  };
}

function readUsage(raw: unknown): UsageView {
  const usage = asRecord(asRecord(raw)?.usage);
  if (!usage || typeof usage.total_input_tokens !== "number") {
    throw new Error("Decision response had no input token count.");
  }
  const totalOutputTokens = typeof usage.total_output_tokens === "number" ? usage.total_output_tokens : 0;
  const totalTokens =
    typeof usage.total_tokens === "number" ? usage.total_tokens : usage.total_input_tokens + totalOutputTokens;
  return {
    totalInputTokens: usage.total_input_tokens,
    totalOutputTokens,
    totalTokens,
    inputTokensByModality: readModalities(usage.input_tokens_by_modality),
  };
}

function readModalities(value: unknown): UsageView["inputTokensByModality"] {
  if (!Array.isArray(value)) return [];
  const rows: UsageView["inputTokensByModality"] = [];
  for (const entry of value) {
    const row = asRecord(entry);
    if (!row || typeof row.tokens !== "number") continue;
    const modality = typeof row.modality === "string" ? row.modality : "unknown";
    rows.push({ modality, tokens: row.tokens });
  }
  return rows;
}

function readProbabilityMap(value: unknown, keys: readonly Queue[]): Record<Queue, number> {
  const record = asRecord(value);
  if (!record) throw new Error("Choice answer had no probabilities.");
  const probabilities = {} as Record<Queue, number>;
  for (const key of keys) {
    const weight = record[key];
    if (typeof weight !== "number") throw new Error(`Missing probability for ${key}.`);
    probabilities[key] = weight;
  }
  return probabilities;
}

function readIndexedProbabilities(value: unknown): Record<string, number> {
  const record = asRecord(value);
  if (!record) throw new Error("Score answer had no probabilities.");
  const probabilities: Record<string, number> = {};
  for (const [key, weight] of Object.entries(record)) {
    if (typeof weight === "number") probabilities[key] = weight;
  }
  if (Object.keys(probabilities).length < 2) throw new Error("Score answer had fewer than 2 levels.");
  return probabilities;
}

function readLegend(value: unknown): Record<string, string> {
  const record = asRecord(value);
  const fallback = urgencyLegend();
  if (!record) return fallback;
  const legend: Record<string, string> = {};
  for (const [key, label] of Object.entries(record)) {
    if (typeof label === "string") legend[key] = label;
  }
  return Object.keys(legend).length > 0 ? legend : fallback;
}

function readConfidence(value: unknown): number {
  if (typeof value !== "number") throw new Error("Answer had no confidence.");
  return value;
}

function isQueue(value: string): value is Queue {
  return (QUEUES as readonly string[]).includes(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
