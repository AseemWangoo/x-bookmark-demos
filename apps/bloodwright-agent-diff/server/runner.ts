import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  MCP_LANE_LABEL,
  MEASURED_LABEL,
  MEMORY_LABEL,
  MEMORY_UNAVAILABLE,
  PLAYWRIGHT_LANE_LABEL,
  SCRIPTED_NOTE,
  SESSION_LANE_LABEL,
} from "../shared/labels.ts";
import { PSS_SAMPLE_MS, WORKER_TIMEOUT_MS } from "../shared/limits.ts";
import { median, peakSample } from "../shared/memory.ts";
import { TASK_STEPS } from "../shared/task.ts";
import { measureOutput } from "../shared/tokens.ts";
import type { BrowserInfo, LaneId, LaneResult, LiveEvent, RunResult, StepResult } from "../shared/types.ts";
import { procAvailable, sampleTreeMemory } from "./proc.ts";
import type { WorkerEvent } from "./workers/protocol.ts";

const ROOT = join(import.meta.dir, "..");

export async function runComparison(options: {
  runs: 1 | 3;
  browser: BrowserInfo;
  fixtureUrl: string;
  onEvent: (event: LiveEvent) => void;
}): Promise<RunResult> {
  const bloodwrightRuns: LaneResult[] = [];
  const playwrightRuns: LaneResult[] = [];

  for (let index = 0; index < options.runs; index += 1) {
    options.onEvent({
      type: "status",
      message: `Run ${index + 1} of ${options.runs}: Bloodwright lane`,
    });
    const bloodwright = await runLane({
      lane: "bloodwright",
      worker: join(ROOT, "server/workers/bloodwright-mcp.ts"),
      browser: options.browser,
      fixtureUrl: options.fixtureUrl,
      runIndex: index,
      runCount: options.runs,
      onEvent: options.onEvent,
    });
    bloodwrightRuns.push(bloodwright);

    options.onEvent({
      type: "status",
      message: `Run ${index + 1} of ${options.runs}: Playwright lane`,
    });
    const playwright = await runLane({
      lane: "playwright",
      worker: join(ROOT, "server/workers/playwright.ts"),
      browser: options.browser,
      fixtureUrl: options.fixtureUrl,
      runIndex: index,
      runCount: options.runs,
      onEvent: options.onEvent,
    });
    playwrightRuns.push(playwright);
  }

  const result: RunResult = {
    source: "live",
    recordedAt: null,
    measuredLabel: MEASURED_LABEL,
    runCount: options.runs,
    runtime: `Bun ${Bun.version}`,
    browser: options.browser,
    scriptedNote: SCRIPTED_NOTE,
    bloodwright: summarizeLane(bloodwrightRuns),
    playwright: summarizeLane(playwrightRuns),
  };
  options.onEvent({ type: "run_complete", result });
  return result;
}

async function runLane(options: {
  lane: LaneId;
  worker: string;
  browser: BrowserInfo;
  fixtureUrl: string;
  runIndex: number;
  runCount: number;
  onEvent: (event: LiveEvent) => void;
}): Promise<LaneResult> {
  const laneTmp = await mkdtemp(join(tmpdir(), `bw-lane-${options.lane}-`));
  await mkdir(laneTmp, { recursive: true });
  const started = performance.now();
  const proc = Bun.spawn(["bun", options.worker], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      EXECUTABLE_PATH: options.browser.path,
      FIXTURE_URL: options.fixtureUrl,
      TMPDIR: laneTmp,
      TMP: laneTmp,
      TEMP: laneTmp,
    },
  });

  const memoryOk = await procAvailable();
  const pssSamples: number[] = [];
  const rssSamples: number[] = [];
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      if (memoryOk && proc.pid) {
        const sample = await sampleTreeMemory(proc.pid, laneTmp);
        if (sample.pssKb !== null) pssSamples.push(sample.pssKb);
        if (sample.rssKb !== null) rssSamples.push(sample.rssKb);
      }
      await Bun.sleep(PSS_SAMPLE_MS);
    }
  })();

  const timeout = setTimeout(() => {
    proc.kill();
  }, WORKER_TIMEOUT_MS);

  options.onEvent({
    type: "lane_start",
    lane: options.lane,
    label: options.lane === "bloodwright" ? MCP_LANE_LABEL : PLAYWRIGHT_LANE_LABEL,
    runIndex: options.runIndex,
    runCount: options.runCount,
  });

  const steps: StepResult[] = [];
  let confirmation = "";
  let laneMode: "mcp" | "session" | "playwright" = options.lane === "playwright" ? "playwright" : "mcp";
  let workerError: string | null = null;
  let wallMs = 0;

  try {
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const chunk of proc.stdout) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as WorkerEvent;
        switch (event.type) {
          case "step": {
            const measured = measureOutput(event.output);
            const step: StepResult = {
              id: event.id,
              action: event.action,
              durationMs: event.durationMs,
              output: event.output,
              bytes: measured.bytes,
              tokens: measured.tokens,
              checkpoint: event.checkpoint,
              isDiff: event.isDiff,
              changed: event.changed,
            };
            steps.push(step);
            options.onEvent({ type: "step", lane: options.lane, step });
            break;
          }
          case "done":
            confirmation = event.confirmation;
            laneMode = event.laneMode;
            wallMs = performance.now() - started;
            break;
          case "error":
            workerError = event.message;
            break;
          default: {
            const exhaustive: never = event;
            throw new Error(`Unhandled worker event: ${JSON.stringify(exhaustive)}`);
          }
        }
      }
    }
    const stderr = await new Response(proc.stderr).text();
    const code = await proc.exited;
    if (workerError) throw new Error(workerError);
    if (code !== 0) throw new Error(stderr.trim() || `Worker exited ${code}`);
    if (steps.length !== TASK_STEPS.length) {
      throw new Error(`Lane ${options.lane} returned ${steps.length} steps`);
    }
  } finally {
    sampling = false;
    clearTimeout(timeout);
    await sampler;
    await rm(laneTmp, { recursive: true, force: true });
  }

  const peakPssKb = memoryOk ? peakSample(pssSamples) : null;
  const peakRssKb = memoryOk ? peakSample(rssSamples) : null;
  const label =
    options.lane === "playwright"
      ? PLAYWRIGHT_LANE_LABEL
      : laneMode === "session"
        ? SESSION_LANE_LABEL
        : MCP_LANE_LABEL;

  const result: LaneResult = {
    lane: options.lane,
    label,
    wallMs: wallMs || performance.now() - started,
    peakPssKb,
    peakRssKb,
    memoryNote: peakPssKb === null ? MEMORY_UNAVAILABLE : MEMORY_LABEL,
    totalBytes: steps.reduce((sum, step) => sum + step.bytes, 0),
    totalTokens: steps.reduce((sum, step) => sum + step.tokens, 0),
    confirmation,
    steps,
  };
  options.onEvent({ type: "lane_end", lane: options.lane, result });
  return result;
}

function summarizeLane(runs: LaneResult[]): LaneResult {
  const last = runs[runs.length - 1]!;
  if (runs.length === 1) return last;
  return {
    ...last,
    wallMs: median(runs.map((run) => run.wallMs)),
    peakPssKb: medianNullable(runs.map((run) => run.peakPssKb)),
    peakRssKb: medianNullable(runs.map((run) => run.peakRssKb)),
    totalBytes: median(runs.map((run) => run.totalBytes)),
    totalTokens: median(runs.map((run) => run.totalTokens)),
  };
}

function medianNullable(values: Array<number | null>): number | null {
  if (values.some((value) => value === null)) return null;
  return median(values as number[]);
}
