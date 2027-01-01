import { extractHtml } from "../extract/extract.ts";
import type { HtmlxRunner } from "../wasm/load.ts";
import { summarize, type SampleStats } from "./stats.ts";

export const WARMUP_BATCHES = 3;
export const MEASURED_BATCHES = 15;
export const MIN_BATCH_MS = 8;

export type BenchResult = {
  blood: SampleStats;
  js: SampleStats;
  batchIters: number;
  warmupBatches: number;
  measuredBatches: number;
  bloodOutput: string;
  jsOutput: string;
  identical: boolean;
};

function now(): number {
  return performance.now();
}

function timeBatch(fn: () => void, iters: number): number {
  const t0 = now();
  for (let i = 0; i < iters; i++) fn();
  return (now() - t0) / iters;
}

function chooseIters(fn: () => void): number {
  let iters = 1;
  for (let n = 0; n < 16; n++) {
    const t0 = now();
    for (let i = 0; i < iters; i++) fn();
    const elapsed = now() - t0;
    if (elapsed >= MIN_BATCH_MS) return iters;
    iters *= 2;
  }
  return iters;
}

export function runArenaBench(html: string, blood: HtmlxRunner): BenchResult {
  const bloodFn = () => {
    blood.extractHtml(html);
  };
  const jsFn = () => {
    extractHtml(html);
  };

  const bloodIters = chooseIters(bloodFn);
  const jsIters = chooseIters(jsFn);
  const batchIters = Math.max(bloodIters, jsIters);

  for (let i = 0; i < WARMUP_BATCHES; i++) {
    timeBatch(bloodFn, batchIters);
    timeBatch(jsFn, batchIters);
  }

  const bloodSamples: number[] = [];
  const jsSamples: number[] = [];
  for (let i = 0; i < MEASURED_BATCHES; i++) {
    bloodSamples.push(timeBatch(bloodFn, batchIters));
    jsSamples.push(timeBatch(jsFn, batchIters));
  }

  const bloodOutput = blood.extractHtml(html);
  const jsOutput = extractHtml(html);

  return {
    blood: summarize(bloodSamples),
    js: summarize(jsSamples),
    batchIters,
    warmupBatches: WARMUP_BATCHES,
    measuredBatches: MEASURED_BATCHES,
    bloodOutput,
    jsOutput,
    identical: bloodOutput === jsOutput,
  };
}

export function compareLine(bloodMedian: number, jsMedian: number): string {
  if (bloodMedian < jsMedian) {
    return "Blood wasm median was lower than this JS implementation on this input, in this browser.";
  }
  if (jsMedian < bloodMedian) {
    return "This JS implementation's median was lower than the Blood wasm median on this input, in this browser.";
  }
  return "Blood wasm and this JS implementation had the same median on this input, in this browser.";
}
