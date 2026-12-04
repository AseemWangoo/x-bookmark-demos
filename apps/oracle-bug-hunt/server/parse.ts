import { z } from "zod";

import { LAWS, type LawId } from "../shared/laws.ts";
import type { RuleView } from "../shared/types.ts";

const ansi = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text: string): string {
  return text.replace(ansi, "");
}

const assertionSchema = z.object({
  ancestorTitles: z.array(z.string()),
  status: z.string(),
  title: z.string(),
  failureMessages: z.array(z.string()).nullable(),
});

const vitestSchema = z.object({
  testResults: z.array(
    z.object({
      assertionResults: z.array(assertionSchema),
    }),
  ),
});

function verboseBlocks(verbose: string): Map<string, string> {
  const blocks = new Map<string, string>();
  for (const part of stripAnsi(verbose).split(/\n(?=\s*FAIL\s+)/)) {
    const header = /^\s*FAIL\s+\S+\s+>\s+(.+)$/m.exec(part);
    const name = header?.[1]?.trim();
    if (name) blocks.set(name, part);
  }
  return blocks;
}

function historyLines(message: string): string[] {
  const found: string[] = [];
  for (const line of message.split("\n")) {
    const match = /^\s*History: (.+)$/.exec(line);
    const history = match?.[1]?.trim();
    if (history) found.push(history);
  }
  return found;
}

function field(message: string, label: string): string | undefined {
  for (const line of message.split("\n")) {
    const match = new RegExp(`^\\s*${label}: (.+)$`).exec(line);
    if (match?.[1]) return match[1].trim();
  }
  return undefined;
}

export function parseVitestJson(raw: unknown, verbose = ""): RuleView[] {
  const parsed = vitestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Vitest JSON did not match the reporter shape (testResults[].assertionResults).");
  }
  const byLaw = new Map<LawId, { failed: { message: string; history: string; shrunk?: string }[]; passed: number }>();
  for (const law of LAWS) byLaw.set(law.id, { failed: [], passed: 0 });
  const blocks = verboseBlocks(verbose);

  for (const file of parsed.data.testResults) {
    for (const assertion of file.assertionResults) {
      const id = assertion.ancestorTitles[0];
      if (!isLawId(id)) continue;
      const bucket = byLaw.get(id);
      if (!bucket) continue;
      if (assertion.status === "passed") {
        bucket.passed += 1;
        continue;
      }
      if (assertion.status !== "failed") continue;
      const fromJson = stripAnsi((assertion.failureMessages ?? []).join("\n"));
      const fromVerbose = blocks.get(`${id} > ${assertion.title}`);
      const message = fromVerbose ?? fromJson;
      const shrunkInput = counterexample(message);
      const history = shortest(historyLines(message));
      const input = shrunkInput?.input ?? history;
      const shrunk = shrunkInput?.shrunk ?? /^\s*Shrunk (\d+) time/m.exec(message)?.[1];
      if (input) bucket.failed.push({ message, history: input, shrunk });
    }
  }

  return LAWS.map((law) => {
    const bucket = byLaw.get(law.id);
    if (!bucket || (bucket.passed === 0 && bucket.failed.length === 0)) {
      throw new Error(`Vitest did not report oracle property ${law.id}.`);
    }
    const base = {
      id: law.id,
      statement: law.statement,
      authority: law.authority,
      limits: law.limits,
    };
    if (bucket.failed.length === 0) return { ...base, status: "pass" as const };
    const shrunkOnes = bucket.failed.filter((item) => item.shrunk);
    const pool = shrunkOnes.length > 0 ? shrunkOnes : bucket.failed;
    const chosen = pool.reduce((best, item) => (item.history.length < best.history.length ? item : best));
    const difference = field(chosen.message, "Difference");
    return {
      ...base,
      status: "fail" as const,
      smallestInput: chosen.history,
      difference,
      checkpoint: /checkpoint "([^"]+)"/.exec(chosen.message)?.[1],
      shrunk: chosen.shrunk,
    };
  });
}

function counterexample(message: string): { input: string; shrunk?: string } | undefined {
  let raw: string | undefined;
  let shrunk: string | undefined;
  for (const line of message.split("\n")) {
    const example = /^\s*Counterexample: (.+)$/.exec(line);
    if (example?.[1]) raw = example[1].trim();
    const times = /^\s*Shrunk (\d+) time/.exec(line);
    if (times?.[1]) shrunk = times[1];
  }
  if (!raw) return undefined;
  let input = raw;
  try {
    const value = JSON.parse(raw) as unknown;
    if (Array.isArray(value) && value.length === 1) input = JSON.stringify(value[0]);
  } catch {
    input = raw;
  }
  return { input, shrunk };
}

function shortest(values: string[]): string | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((best, item) => (item.length < best.length ? item : best));
}

function isLawId(value: string | undefined): value is LawId {
  return LAWS.some((law) => law.id === value);
}

/**
 * Outcomes that are gaps. Quoted from oracle-gaps/report.mjs `gapOutcomes`.
 * A kill is `outcome === "killed" && !probeGuard` (renderReport / renderStdout).
 */
const GAP_OUTCOMES = new Set([
  "survived",
  "crashed",
  "unreached",
  "random-only-kill",
  "agreement-only-kill",
  "unregistered-kill",
  "framework-error",
  "timeout",
  "setup-error",
  "does-not-apply",
  "blocked",
]);

const gapFileSchema = z.object({
  provisional: z.boolean().optional(),
  results: z.array(
    z.object({
      outcome: z.string(),
      probeGuard: z.boolean().optional(),
    }),
  ),
});

export type GapCounts = {
  killed: number;
  gaps: number;
  mutants: number;
  unowned: number;
  provisional: boolean;
};

export function classifyGapResults(raw: unknown): GapCounts {
  const parsed = gapFileSchema.safeParse(raw);
  if (!parsed.success) throw new Error("oracle-gaps results.json did not have a results array.");
  const rows = parsed.data.results.filter((row) => !row.probeGuard);
  const killed = rows.filter((row) => row.outcome === "killed").length;
  const gaps = rows.filter((row) => GAP_OUTCOMES.has(row.outcome)).length;
  const unowned = rows.filter((row) => row.outcome === "unowned").length;
  return {
    killed,
    gaps,
    mutants: parsed.data.results.length,
    unowned,
    provisional: parsed.data.provisional === true,
  };
}

const summaryRe =
  /^oracle-gaps: summary [^:]+: (\d+) mutants, (\d+) killed, (\d+) gaps, (\d+) unowned \(warnings\)\./m;
const doneRe = /^oracle-gaps: done completed, (\d+) gaps?( \(provisional\))?, report (.+)$/m;
const noteRe = /^oracle-gaps: note provisional: (.+)$/m;

export type GapStream = {
  summaryLine: string;
  doneLine: string;
  provisionalNote?: string;
  reportPath: string;
  killed: number;
  gaps: number;
  mutants: number;
  unowned: number;
  provisional: boolean;
};

export function parseGapStream(stdout: string, stderr: string): GapStream {
  const text = stripAnsi(`${stdout}\n${stderr}`);
  const summary = summaryRe.exec(text);
  const done = doneRe.exec(text);
  if (!summary || !done) {
    throw new Error("oracle-gaps finished without the summary and done lines from --help.");
  }
  const summaryGaps = Number(summary[3]);
  const doneGaps = Number(done[1]);
  if (summaryGaps !== doneGaps) {
    throw new Error(`oracle-gaps summary says ${summaryGaps} gaps and the done line says ${doneGaps}.`);
  }
  const summaryLine = summary[0];
  const doneLine = done[0];
  const provisional = done[2] !== undefined;
  const note = noteRe.exec(text);
  return {
    summaryLine,
    doneLine,
    provisionalNote: note?.[1],
    reportPath: done[3] ?? "",
    mutants: Number(summary[1]),
    killed: Number(summary[2]),
    gaps: Number(summary[3]),
    unowned: Number(summary[4]),
    provisional,
  };
}
