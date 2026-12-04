import type { LawId } from "./laws.ts";

export type Implementation = "buggy" | "fixed";

export type RuleView = {
  id: LawId;
  statement: string;
  authority: string;
  limits: string;
  status: "pass" | "fail" | "pending";
  smallestInput?: string;
  difference?: string;
  checkpoint?: string;
  shrunk?: string;
};

export type GapView = {
  killed: number;
  gaps: number;
  mutants: number;
  unowned: number;
  /** killed / (killed + gaps). Derived here. There is no mutationScore API. */
  derivedKillRate: number | null;
  provisional: boolean;
  provisionalNote?: string;
  summaryLine: string;
  doneLine: string;
  reportPath: string;
  resultsPath: string;
  command: string;
  durationMs: number;
  sample: number | null;
  contexts: number;
};

export type OracleRunView = {
  implementation: Implementation;
  rules: RuleView[];
  gaps: GapView;
  vitestDurationMs: number;
  fixture: true;
};

export type ModePayload = {
  demo: boolean;
  packageName: "@tanstack/oracles";
  version: string;
  license: string;
  vendored: true;
  sample: number | null;
};
