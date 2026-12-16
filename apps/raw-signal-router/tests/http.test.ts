import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { SAMPLES } from "../fixtures/catalog.ts";
import { LATENCY_MEASURED, RECORDED_HAND_AUTHORED } from "../shared/labels.ts";
import { createApp } from "../server/http.ts";
import type { DecisionsCaller } from "../server/gemini.ts";

const SECRET = "gemini-test-key-should-not-leak";

test("status hides the key and defaults to recorded", async () => {
  const app = createApp({ env: { GEMINI_API_KEY: SECRET }, mediaRoot: "/tmp/raw-signal-missing" });
  const response = await app.handle(new Request("http://desk.local/api/status"));
  const text = await response.text();
  expect(text).not.toContain(SECRET);
  expect(text).not.toContain("GEMINI_API_KEY");
  const body = JSON.parse(text) as { defaultMode: string; liveAvailable: boolean; samples: unknown[] };
  expect(body.defaultMode).toBe("recorded");
  expect(body.liveAvailable).toBe(true);
  expect(body.samples.length).toBeGreaterThanOrEqual(20);
});

test("recorded decide replays the hand-authored fixture", async () => {
  const app = createApp({ env: {} });
  const sample = SAMPLES[0];
  if (!sample) throw new Error("missing sample");
  const response = await app.handle(
    new Request("http://desk.local/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "recorded", sample: sample.name }),
    }),
  );
  const text = await response.text();
  expect(response.status).toBe(200);
  expect(text).toContain(RECORDED_HAND_AUTHORED);
  expect(text).not.toContain(LATENCY_MEASURED);
  const body = JSON.parse(text) as { answers: { urgency: { display: number; score: number } }; outputCostUsd: number };
  expect(body.answers.urgency.display).toBeCloseTo(body.answers.urgency.score + 1);
  expect(body.outputCostUsd).toBe(0);
});

test("a failed live call falls back to recorded and redacts the key", async () => {
  const caller: DecisionsCaller = {
    create: async () => {
      throw new Error(`upstream rejected ${SECRET}`);
    },
  };
  const mediaRoot = await mkdtemp(join(tmpdir(), "raw-signal-"));
  const sampleForDisk = SAMPLES[0];
  if (!sampleForDisk) throw new Error("missing sample");
  await writeFile(join(mediaRoot, sampleForDisk.name), "fixture-bytes");
  const app = createApp({
    env: { GEMINI_API_KEY: SECRET },
    caller,
    mediaRoot,
  });
  const sample = SAMPLES[0];
  if (!sample) throw new Error("missing sample");
  const response = await app.handle(
    new Request("http://desk.local/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "live", sample: sample.name }),
    }),
  );
  const text = await response.text();
  expect(response.status).toBe(200);
  expect(text).not.toContain(SECRET);
  expect(text).toContain("[redacted]");
  expect(text).toContain(RECORDED_HAND_AUTHORED);
  const body = JSON.parse(text) as { mode: string; fallback: { notice: string } | null };
  expect(body.mode).toBe("recorded");
  expect(body.fallback?.notice).toContain("Live call failed");
});

test("a successful live call reports measured latency and a paid-tier estimate", async () => {
  const caller: DecisionsCaller = {
    create: async () => ({
      answers: {
        queue: {
          type: "choice",
          choice: "bug",
          confidence: 0.8,
          probabilities: { billing: 0.05, bug: 0.8, sales: 0.1, spam: 0.05 },
        },
        needs_human: { type: "noul", noul: 0.66, confidence: 0.66 },
        urgency: {
          type: "score",
          score: 2.5,
          confidence: 0.4,
          probabilities: { "0": 0.1, "1": 0.1, "2": 0.4, "3": 0.2, "4": 0.2 },
          legend: { "0": "Not urgent." },
        },
      },
      usage: {
        total_input_tokens: 2000,
        total_output_tokens: 0,
        total_tokens: 2000,
        input_tokens_by_modality: [{ modality: "image", tokens: 2000 }],
      },
    }),
  };
  const app = createApp({ env: { GEMINI_API_KEY: SECRET }, caller });
  const response = await app.handle(
    new Request("http://desk.local/api/decide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "live",
        file: { name: "shot.png", mime: "image/png", dataBase64: "aGk=" },
      }),
    }),
  );
  const text = await response.text();
  expect(text).not.toContain(SECRET);
  const body = JSON.parse(text) as {
    mode: string;
    latencyLabel: string;
    answers: { urgency: { display: number } };
    costUsd: number;
    outputCostUsd: number;
    costLabel: string;
  };
  expect(body.mode).toBe("live");
  expect(body.latencyLabel).toBe(LATENCY_MEASURED);
  expect(body.answers.urgency.display).toBeCloseTo(3.5);
  expect(body.costUsd).toBeCloseTo(0.0002);
  expect(body.outputCostUsd).toBe(0);
  expect(body.costLabel).toBe("paid-tier estimate");
});
