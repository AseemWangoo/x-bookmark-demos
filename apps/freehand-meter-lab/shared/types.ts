export const HARNESSES = ["freehand", "heavy"] as const;
export type Harness = (typeof HARNESSES)[number];

export const RUN_MODES = ["recorded", "live"] as const;
export type RunMode = (typeof RUN_MODES)[number];

export type HistoryKind = "user" | "assistant" | "tool" | "harness" | "other";

export type HistoryRow = {
  id: string;
  kind: HistoryKind;
  title: string;
  detail: string;
};

export type Meter = {
  harness: Harness;
  turn: number;
  contextTokens: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number | null;
  costUsd: number | null;
  costKnown: boolean;
  elapsedMs: number;
  recorded: boolean;
  statusLine: string;
};

export type DeskEvent =
  | { type: "meta"; harness: Harness; mode: RunMode; model: string | null; recorded: boolean }
  | { type: "task"; source: string; tests: string }
  | { type: "description"; description: string; command: string }
  | {
      type: "command";
      description: string;
      command: string;
      exitCode: number | null;
      timedOut: boolean;
      blocked: boolean;
      output: string;
    }
  | {
      type: "transcript";
      count: number;
      previousCount: number;
      tokens: number;
      shrunk: boolean;
      note: string | null;
      rows: HistoryRow[];
    }
  | { type: "meter"; meter: Meter }
  | { type: "assistant"; text: string }
  | { type: "done"; passed: boolean; error: string | null }
  | { type: "error"; message: string };

export type ModePayload = {
  demo: boolean;
  liveAvailable: boolean;
  model: string;
  sdk: "ai@7.1.0";
  gateway: "@ai-sdk/gateway@4.0.162";
  sandbox: true;
  defaultMode: "recorded";
};

export type TaskPayload = {
  title: string;
  source: string;
  tests: string;
  sourceName: string;
  testName: string;
};

export function harnessLabel(harness: Harness): string {
  switch (harness) {
    case "freehand":
      return "Freehand-style";
    case "heavy":
      return "Heavy preset";
    default: {
      const unreachable: never = harness;
      return unreachable;
    }
  }
}
