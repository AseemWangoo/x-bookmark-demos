import audit from "../../fixtures/structured-data-audit.json";
import synthesis from "../../fixtures/cross-document-synthesis.json";
import triage from "../../fixtures/parallel-code-triage.json";
import { parseFixture, type TraceFixture } from "../../shared/trace.ts";

const FIXTURES: Record<string, TraceFixture> = {
  "cross-document-synthesis": parseFixture(synthesis),
  "structured-data-audit": parseFixture(audit),
  "parallel-code-triage": parseFixture(triage),
};

export function fixtureForPreset(presetId: string): TraceFixture | null {
  return FIXTURES[presetId] ?? null;
}
