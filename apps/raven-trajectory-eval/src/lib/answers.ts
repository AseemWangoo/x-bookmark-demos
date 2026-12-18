import type { EvidencePassage, EvidenceSource } from "./evidence.ts";
import { NO_EVIDENCE, NOT_ANSWERED } from "./labels.ts";
import type { Question } from "./questions.ts";
import { isRecord } from "./trajectory.ts";

export type Interpreted = {
  status: "answered" | "not_answered";
  headline: string;
  detail: string;
  confidence?: number;
  probabilities?: { label: string; probability: number }[];
  passages: EvidencePassage[];
  evidenceNote: string | null;
};

export function interpretAnswer(raw: unknown, question: Question): Interpreted {
  if (!isRecord(raw) || typeof raw.type !== "string") {
    return unanswered("Missing answer.");
  }
  if (raw.type === "refusal") {
    return unanswered("The model refused this question.");
  }
  if (raw.type !== question.type) {
    return unanswered("Unexpected answer type.");
  }
  switch (question.type) {
    case "noul":
      return interpretNoul(raw, question);
    case "choice":
      return interpretChoice(raw, question);
    case "score":
      return interpretScore(raw, question);
    default: {
      const exhaustive: never = question;
      return exhaustive;
    }
  }
}

export function evidenceNoteFor(passages: EvidencePassage[], resolvedCount: number): string | null {
  if (passages.length === 0) return NO_EVIDENCE;
  if (resolvedCount === 0) return "No source path resolved to a turn or tool call.";
  return null;
}

function interpretNoul(raw: Record<string, unknown>, question: Question): Interpreted {
  if (question.type !== "noul") return unanswered("Unexpected answer type.");
  if (typeof raw.noul !== "number" || !Number.isFinite(raw.noul)) return unanswered("Missing noul probability.");
  const noul = round2(raw.noul);
  const yes = noul >= 0.5;
  const trueText = question.criteria?.["true"];
  const falseText = question.criteria?.["false"];
  const gloss = yes ? trueText : falseText;
  return {
    status: "answered",
    headline: `${yes ? "Yes" : "No"} · ${noul.toFixed(2)}`,
    detail: gloss ? `Probability of yes. ${gloss}` : "Probability of yes, from 0 to 1.",
    confidence: finite(raw.confidence),
    passages: readPassages(raw.evidence),
    evidenceNote: null,
  };
}

function interpretChoice(raw: Record<string, unknown>, question: Question): Interpreted {
  if (question.type !== "choice") return unanswered("Unexpected answer type.");
  if (typeof raw.choice !== "string" || raw.choice.length === 0) return unanswered("Missing choice.");
  const description = question.criteria[raw.choice];
  return {
    status: "answered",
    headline: raw.choice,
    detail: description ?? "Selected option.",
    confidence: finite(raw.confidence),
    probabilities: readProbabilities(raw.probabilities),
    passages: readPassages(raw.evidence),
    evidenceNote: null,
  };
}

function interpretScore(raw: Record<string, unknown>, question: Question): Interpreted {
  if (question.type !== "score") return unanswered("Unexpected answer type.");
  if (typeof raw.score !== "number" || !Number.isFinite(raw.score)) return unanswered("Missing score.");
  const score = round2(raw.score);
  const levels = question.criteria;
  const nearest = Math.min(levels.length - 1, Math.max(0, Math.round(score)));
  const label = levels[nearest] ?? "";
  return {
    status: "answered",
    headline: `${score.toFixed(2)} · level ${nearest + 1} of ${levels.length}`,
    detail: `${label} Levels are indexed from 0.`,
    confidence: finite(raw.confidence),
    probabilities: readProbabilities(raw.probabilities),
    passages: readPassages(raw.evidence),
    evidenceNote: null,
  };
}

function unanswered(detail: string): Interpreted {
  return {
    status: "not_answered",
    headline: NOT_ANSWERED,
    detail,
    passages: [],
    evidenceNote: null,
  };
}

function readPassages(value: unknown): EvidencePassage[] {
  if (!Array.isArray(value)) return [];
  const passages: EvidencePassage[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.text !== "string") continue;
    passages.push({
      text: entry.text,
      score: finite(entry.score),
      start: finite(entry.start),
      end: finite(entry.end),
      sources: readSources(entry.sources),
    });
  }
  return passages;
}

function readSources(value: unknown): EvidenceSource[] {
  if (!Array.isArray(value)) return [];
  const sources: EvidenceSource[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const path = Array.isArray(entry.path)
      ? entry.path.filter((part): part is string | number => typeof part === "string" || typeof part === "number")
      : undefined;
    sources.push({
      path,
      message: finite(entry.message),
      block: entry.block === null ? null : finite(entry.block),
      start: finite(entry.start),
      end: finite(entry.end),
    });
  }
  return sources;
}

function readProbabilities(value: unknown): { label: string; probability: number }[] | undefined {
  if (!isRecord(value)) return undefined;
  const rows = Object.entries(value)
    .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]))
    .map(([label, probability]) => ({ label, probability: round2(probability) }));
  return rows.length > 0 ? rows : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
