import { z } from "zod";

import type { EvidenceSource, IssueDraft, Meter, ProviderId, RunMode } from "./types.ts";

export const imageSchema = z.object({
  mediaType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  dataBase64: z.string().trim().min(1).max(12_000_000),
});

export const draftRequestSchema = z.object({
  mode: z.enum(["recorded", "live"]),
  provider: z.enum(["ollama", "openrouter"]),
  fixtureId: z.string().trim().min(1).max(80).nullable(),
  source: z.enum(["image", "clip"]),
  images: z.array(imageSchema).max(6),
});

export type DraftRequest = {
  mode: RunMode;
  provider: ProviderId;
  fixtureId: string | null;
  source: EvidenceSource;
  images: { mediaType: "image/png" | "image/jpeg" | "image/webp"; dataBase64: string }[];
};

const issueSchema = z.object({
  title: z.string(),
  steps: z.array(z.string()),
  expected: z.string(),
  actual: z.string(),
  labels: z.array(z.string()),
});

const meterSchema = z.object({
  ttftMs: z.number().nullable(),
  tokensPerSec: z.number().nullable(),
  elapsedMs: z.number(),
  outputTokens: z.number().nullable(),
  source: z.literal("recorded"),
  counter: z.string(),
  reasoning: z.enum(["low", "off"]),
  provider: z.literal("recorded"),
  model: z.string(),
});

export const fixtureFileSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(["image", "clip"]),
  media: z.string().min(1),
  alt: z.string().min(1),
  note: z.string().min(1),
  draft: issueSchema,
  meter: meterSchema,
});

export type FixtureFile = {
  id: string;
  label: string;
  kind: EvidenceSource;
  media: string;
  alt: string;
  note: string;
  draft: IssueDraft;
  meter: Meter;
};

export function normalizeBase64(value: string): string {
  const comma = value.indexOf(",");
  const payload = value.startsWith("data:") && comma >= 0 ? value.slice(comma + 1) : value;
  return payload.replace(/\s/g, "");
}
