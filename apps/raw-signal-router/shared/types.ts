import type { BlockType } from "./mime.ts";
import type { Queue } from "./questions.ts";

export type RunMode = "recorded" | "live";

export type ModalityTokens = {
  modality: string;
  tokens: number;
};

export type UsageView = {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  inputTokensByModality: ModalityTokens[];
};

export type QueueAnswer = {
  type: "choice";
  choice: Queue;
  probabilities: Record<Queue, number>;
  confidence: number;
};

export type NoulAnswerView = {
  type: "noul";
  noul: number;
  confidence: number;
  yes: boolean;
};

export type UrgencyAnswer = {
  type: "score";
  score: number;
  display: number;
  displayNote: string;
  probabilities: Record<string, number>;
  legend: Record<string, string>;
  confidence: number;
};

export type AnswersView = {
  queue: QueueAnswer;
  needs_human: NoulAnswerView;
  urgency: UrgencyAnswer;
};

export type DecideHit = {
  ok: true;
  mode: RunMode;
  provenance: string;
  model: string;
  fallback: { notice: string } | null;
  file: { name: string; mime: string; blockType: BlockType };
  answers: AnswersView;
  usage: UsageView;
  latencyMs: number;
  latencyLabel: string;
  inputCostUsd: number;
  outputCostUsd: 0;
  costUsd: number;
  costLabel: string;
  outputCostLabel: string;
};

export type SampleMeta = {
  name: string;
  mime: string;
  blockType: BlockType;
  title: string;
  note: string;
  bytes: number;
};

export type Claim = {
  label: string;
  text: string;
};

export type StatusPayload = {
  model: string;
  defaultMode: "recorded";
  liveAvailable: boolean;
  command: string;
  batchConcurrency: number;
  batchNote: string;
  claims: readonly Claim[];
  samples: SampleMeta[];
};
