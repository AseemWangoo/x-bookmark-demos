import type { TaskStepId } from "./task.ts";

export type LaneId = "bloodwright" | "playwright";

export type DiffLineKind = "add" | "remove" | "sep" | "none" | "plain";

export type StepResult = {
  id: TaskStepId;
  action: string;
  durationMs: number;
  output: string;
  bytes: number;
  tokens: number;
  checkpoint: boolean;
  isDiff: boolean;
  changed: boolean;
};

export type LaneResult = {
  lane: LaneId;
  label: string;
  wallMs: number;
  peakPssKb: number | null;
  peakRssKb: number | null;
  memoryNote: string;
  totalBytes: number;
  totalTokens: number;
  confirmation: string;
  steps: StepResult[];
};

export type BrowserInfo = {
  path: string;
  version: string;
};

export type RunResult = {
  source: "live" | "recorded";
  recordedAt: string | null;
  measuredLabel: string;
  runCount: number;
  runtime: string;
  browser: BrowserInfo;
  scriptedNote: string;
  bloodwright: LaneResult;
  playwright: LaneResult;
};

export type LiveEvent =
  | { type: "status"; message: string }
  | { type: "lane_start"; lane: LaneId; label: string; runIndex: number; runCount: number }
  | { type: "step"; lane: LaneId; step: StepResult }
  | { type: "lane_end"; lane: LaneId; result: LaneResult }
  | { type: "run_complete"; result: RunResult }
  | { type: "error"; message: string };

export type HealthResponse = {
  ok: boolean;
  runtime: string;
  browser: BrowserInfo | null;
  browserError: string | null;
};
