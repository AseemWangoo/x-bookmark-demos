import { mkdtempSync, readFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";

import type { GapView, Implementation, OracleRunView, RuleView } from "../shared/types.ts";
import { GAPS_TIMEOUT_MS, VITEST_TIMEOUT_MS, gapSample } from "./env.ts";
import { classifyGapResults, parseGapStream, parseVitestJson } from "./parse.ts";
import { appRoot } from "./root.ts";
import { runProcess } from "./spawn.ts";
import { stage } from "./stage.ts";

const vitestBin = join(appRoot, "node_modules", ".bin", "vitest");
const gapsBin = join(appRoot, "node_modules", ".bin", "oracle-gaps");

let tail: Promise<unknown> = Promise.resolve();

export type DeskOptions = {
  sample?: number | null;
};

export function runDesk(implementation: Implementation, options: DeskOptions = {}): Promise<OracleRunView> {
  const job = tail.then(
    () => runDeskExclusive(implementation, options),
    () => runDeskExclusive(implementation, options),
  );
  tail = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

async function runDeskExclusive(implementation: Implementation, options: DeskOptions): Promise<OracleRunView> {
  const sample = options.sample === undefined ? gapSample(process.env) : options.sample;
  stage(implementation);
  const vitestStarted = Date.now();
  const rules = await runVitest();
  const vitestDurationMs = Date.now() - vitestStarted;
  const gaps = await runGaps(sample);
  return { implementation, rules, gaps, vitestDurationMs, fixture: true };
}

async function runVitest(): Promise<RuleView[]> {
  const dir = mkdtempSync(join(tmpdir(), "oracle-vitest-"));
  const outputFile = join(dir, "report.json");
  const result = await runProcess(
    vitestBin,
    ["run", "--config", "vitest.config.ts", "--reporter=json", "--reporter=verbose", `--outputFile=${outputFile}`],
    VITEST_TIMEOUT_MS,
    { ORACLE_SEED: "1" },
  );
  if (result.timedOut) throw new Error("Vitest exceeded 60s.");
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(outputFile, "utf8"));
  } catch (error) {
    const detail = `${result.stderr}\n${result.stdout}`.slice(-2500);
    throw new Error(`Vitest did not write a JSON report (exit ${result.code}). ${detail}`);
  }
  return parseVitestJson(raw, `${result.stdout}\n${result.stderr}`);
}

async function runGaps(sample: number | null): Promise<GapView> {
  const contexts = Math.max(1, availableParallelism());
  const out = mkdtempSync(join(tmpdir(), "oracle-gaps-"));
  const args = [
    "--package",
    ".",
    "--source",
    "cart/owned.ts",
    "--seed",
    "1",
    "--contexts",
    String(contexts),
    "--out",
    out,
  ];
  if (sample !== null) args.push("--sample", String(sample));
  const started = Date.now();
  const result = await runProcess(gapsBin, args, GAPS_TIMEOUT_MS);
  const durationMs = Date.now() - started;
  if (result.timedOut) throw new Error("oracle-gaps exceeded 180s.");
  const text = `${result.stdout}\n${result.stderr}`;
  if (result.code !== 0) {
    throw new Error(`oracle-gaps exited ${result.code}. ${text.slice(-2500)}`);
  }
  const stream = parseGapStream(result.stdout, result.stderr);
  const resultsPath = join(out, "results.json");
  const classified = classifyGapResults(JSON.parse(readFileSync(resultsPath, "utf8")));
  if (
    classified.killed !== stream.killed ||
    classified.gaps !== stream.gaps ||
    classified.unowned !== stream.unowned ||
    classified.mutants !== stream.mutants
  ) {
    throw new Error(
      `oracle-gaps summary (${stream.killed} killed, ${stream.gaps} gaps) disagreed with results.json (${classified.killed} killed, ${classified.gaps} gaps).`,
    );
  }
  const judged = stream.killed + stream.gaps;
  const command = `oracle-gaps ${args.join(" ")}`;
  return {
    killed: stream.killed,
    gaps: stream.gaps,
    mutants: stream.mutants,
    unowned: stream.unowned,
    derivedKillRate: judged === 0 ? null : stream.killed / judged,
    provisional: stream.provisional || classified.provisional,
    provisionalNote: stream.provisionalNote,
    summaryLine: stream.summaryLine,
    doneLine: stream.doneLine,
    reportPath: stream.reportPath,
    resultsPath,
    command,
    durationMs,
    sample,
    contexts,
  };
}
