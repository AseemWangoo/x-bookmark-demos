import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { recordedDocument, recordedHit, SAMPLES } from "../fixtures/catalog.ts";
import {
  LATENCY_MEASURED,
  LATENCY_RECORDED,
  RECORDED_CAPTURED,
  RECORDED_HAND_AUTHORED,
} from "../shared/labels.ts";

const resultsDir = join(import.meta.dir, "../fixtures/results");

test("recorded fixtures are labeled hand-authored, not measured", () => {
  expect(SAMPLES.length).toBeGreaterThanOrEqual(20);
  for (const sample of SAMPLES) {
    const hit = recordedHit(sample);
    expect(hit.mode).toBe("recorded");
    expect(hit.provenance).toBe(RECORDED_HAND_AUTHORED);
    expect(hit.provenance).not.toBe(RECORDED_CAPTURED);
    expect(hit.latencyLabel).toBe(LATENCY_RECORDED);
    expect(hit.latencyLabel).not.toBe(LATENCY_MEASURED);
  }
});

test("committed result files match the hand-authored fixtures", () => {
  const names = readdirSync(resultsDir).filter((name) => name.endsWith(".json")).sort();
  expect(names).toEqual(SAMPLES.map((sample) => `${sample.name}.json`).sort());
  for (const sample of SAMPLES) {
    const onDisk = JSON.parse(readFileSync(join(resultsDir, `${sample.name}.json`), "utf8")) as {
      provenance: string;
      latencyLabel: string;
    };
    expect(onDisk).toEqual(recordedDocument(sample));
    expect(onDisk.provenance).toBe(RECORDED_HAND_AUTHORED);
    expect(onDisk.latencyLabel).toBe(LATENCY_RECORDED);
  }
});
