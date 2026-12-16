export const MODEL_ID = "gemini-decision-2";

export const RUN_COMMAND = "cd apps/raw-signal-router && bun install && bun run dev";

export const RECORDED_HAND_AUTHORED = "recorded fixture (hand-authored)";

export const RECORDED_CAPTURED = "recorded Gemini Decision 2 output";

export const LIVE_PROVENANCE = "live Gemini Decision 2";

export const LATENCY_RECORDED = "recorded fixture latency";

export const LATENCY_MEASURED = "measured round trip";

export const COST_LABEL = "paid-tier estimate";

export const OUTPUT_COST_LABEL = "output $0";

export const URGENCY_NOTE = "Shown as score + 1. Score levels are indexed from 0.";

export const BATCH_NOTE =
  "Batch sends one Decisions request per file, 4 at a time. The Gemini Batch API is not used.";

export const INPUT_TEXT = "Inbound item. Route it.";

export const INPUT_USD_PER_MILLION = 0.1;

export const PUBLISHER_CLAIMS = [
  {
    label: "publisher claim",
    text: "Google says Gemini Decision 2 lowers end-to-end API latency to 120–170 ms.",
  },
  {
    label: "publisher claim",
    text: "Google says Gemini Decision 2 is frontier on the Artificial Analysis Decision Index (score 79).",
  },
] as const;
