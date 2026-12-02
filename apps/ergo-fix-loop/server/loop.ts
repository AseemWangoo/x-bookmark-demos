import { costUsd, rateForProvider, tokensPerSecond } from "../shared/cost.ts";
import { RECORDED_STEPS } from "../shared/fixture.ts";
import { recordedMetrics } from "./recorded.ts";
import { applyUnifiedDiff, extractDiff } from "../shared/patch.ts";
import {
  BEDROCK_MODEL_ID,
  LIVE_BANNER,
  MIN_MAX_TOKENS,
  MODEL_ID,
  RECORDED_BANNER,
  STEP_CAP,
  type DeskMode,
  type LiveTarget,
  type Metrics,
  type RunView,
  type StepStatus,
  type StepView,
} from "../shared/types.ts";
import type { CompletionRequest, CompletionResult } from "./complete.ts";
import { hasBedrockToken, hasOpenRouterKey, readEffort } from "./env.ts";
import { runSandbox, type SandboxResult } from "./sandbox.ts";

const LIVE_MISSING_KEY = "Live mode needs OPENROUTER_API_KEY. Staying in recorded demo mode. No OpenRouter or Bedrock call was made.";
const BEDROCK_MISSING_TOKEN = "Bedrock needs AWS_BEARER_TOKEN_BEDROCK. Staying in recorded demo mode. No OpenRouter or Bedrock call was made.";
const FIXTURE_ONLY = "Recorded demo mode only replays the hand-authored fixture. Load the fixture, or choose live mode with a key.";

export type CompletionClient = {
  complete: (request: CompletionRequest) => Promise<CompletionResult>;
};

export type RunRecord = {
  id: string;
  requestedMode: DeskMode;
  mode: DeskMode;
  target: LiveTarget;
  fallback?: string;
  source: string;
  tests: string;
  baseline: SandboxResult;
  steps: StepView[];
  status: RunView["status"];
};

export function createRunStore(): Map<string, RunRecord> {
  return new Map();
}

export async function startRun(options: {
  source: string;
  tests: string;
  requestedMode: DeskMode;
  target: LiveTarget;
  env: Record<string, string | undefined>;
  store: Map<string, RunRecord>;
}): Promise<RunView> {
  const baseline = await runSandbox({ source: options.source, tests: options.tests, parentEnv: sandboxParent(options.env) });
  const fallback = fallbackFor(options.requestedMode, options.target, options.env);
  const mode: DeskMode = fallback ? "recorded" : options.requestedMode;
  const record: RunRecord = {
    id: crypto.randomUUID(),
    requestedMode: options.requestedMode,
    mode,
    target: options.target,
    fallback,
    source: options.source,
    tests: options.tests,
    baseline,
    steps: [],
    status: baseline.passed ? "passed" : "needs_step",
  };
  options.store.set(record.id, record);
  return toView(record);
}

export function readRun(store: Map<string, RunRecord>, runId: string): RunView | undefined {
  const record = store.get(runId);
  if (!record) return undefined;
  return toView(record);
}

export async function continueRun(options: {
  runId: string;
  env: Record<string, string | undefined>;
  store: Map<string, RunRecord>;
  client?: CompletionClient;
}): Promise<{ ok: true; view: RunView } | { ok: false; status: number; error: string }> {
  const record = options.store.get(options.runId);
  if (!record) return { ok: false, status: 404, error: "Unknown run." };
  if (record.status !== "needs_step") return { ok: true, view: toView(record) };
  if (record.steps.length >= STEP_CAP) {
    record.status = "capped";
    return { ok: true, view: toView(record) };
  }
  if (record.mode === "recorded") return stepRecorded(record, options.env);
  return stepLive(record, options.env, options.client);
}

async function stepRecorded(
  record: RunRecord,
  env: Record<string, string | undefined>,
): Promise<{ ok: true; view: RunView } | { ok: false; status: number; error: string }> {
  const spec = RECORDED_STEPS[record.steps.length];
  if (!spec) {
    record.status = record.baseline.passed || record.steps.some((step) => step.status === "tests_passed") ? "passed" : "capped";
    return { ok: true, view: toView(record) };
  }
  if (record.source !== spec.before) return { ok: false, status: 409, error: FIXTURE_ONLY };
  const applied = applyUnifiedDiff(record.source, spec.diff);
  if (!applied.ok) return { ok: false, status: 500, error: applied.error };
  const tested = await runSandbox({ source: applied.source, tests: record.tests, parentEnv: sandboxParent(env) });
  record.source = applied.source;
  record.steps.push({
    index: record.steps.length + 1,
    status: tested.passed ? "tests_passed" : "tests_failed",
    explanation: spec.explanation,
    diff: spec.diff,
    testOutput: tested.timedOut ? `Timed out.\n${tested.output}` : tested.output,
    metrics: recordedMetrics(spec),
  });
  record.status = tested.passed ? "passed" : record.steps.length >= STEP_CAP ? "capped" : "needs_step";
  return { ok: true, view: toView(record) };
}

async function stepLive(
  record: RunRecord,
  env: Record<string, string | undefined>,
  client: CompletionClient | undefined,
): Promise<{ ok: true; view: RunView } | { ok: false; status: number; error: string }> {
  const fallback = fallbackFor("live", record.target, env);
  if (fallback || !client) {
    record.mode = "recorded";
    record.fallback = fallback ?? LIVE_MISSING_KEY;
    return stepRecorded(record, env);
  }
  const lastOutput = record.steps.at(-1)?.testOutput ?? record.baseline.output;
  const request: CompletionRequest = {
    target: record.target,
    effort: readEffort(env),
    maxTokens: MIN_MAX_TOKENS,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt(record.source, record.tests, lastOutput) },
    ],
  };
  let completion: CompletionResult;
  try {
    completion = await client.complete(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Live request failed.";
    return { ok: false, status: 502, error: message.slice(0, 500) };
  }
  const diff = extractDiff(completion.content);
  const metrics = liveMetrics(completion);
  if (!diff) {
    pushUnresolved(record, "The reply had no unified diff, so nothing was applied.", completion.content, metrics);
    return { ok: true, view: toView(record) };
  }
  const applied = applyUnifiedDiff(record.source, diff);
  if (!applied.ok) {
    pushUnresolved(record, applied.error, diff, metrics);
    return { ok: true, view: toView(record) };
  }
  const tested = await runSandbox({ source: applied.source, tests: record.tests, parentEnv: sandboxParent(env) });
  record.source = applied.source;
  record.steps.push({
    index: record.steps.length + 1,
    status: tested.passed ? "tests_passed" : "tests_failed",
    explanation: "Live patch from the model reply.",
    diff,
    testOutput: tested.timedOut ? `Timed out.\n${tested.output}` : tested.output,
    metrics,
  });
  record.status = nextStatus(record.steps.at(-1)?.status ?? "tests_failed", record.steps.length);
  return { ok: true, view: toView(record) };
}

function pushUnresolved(record: RunRecord, explanation: string, diff: string, metrics: Metrics): void {
  record.steps.push({
    index: record.steps.length + 1,
    status: "proposed",
    explanation,
    diff,
    testOutput: "Patch was not applied. Tests were not re-run.",
    metrics,
  });
  record.status = record.steps.length >= STEP_CAP ? "capped" : "needs_step";
}

function nextStatus(status: StepStatus, count: number): RunView["status"] {
  if (status === "tests_passed") return "passed";
  if (count >= STEP_CAP) return "capped";
  return "needs_step";
}

function liveMetrics(completion: CompletionResult): Metrics {
  const rate = rateForProvider(completion.provider);
  return {
    label: "live",
    inputTokens: completion.inputTokens,
    outputTokens: completion.outputTokens,
    reasoningTokens: completion.reasoningTokens,
    generationMs: completion.generationMs,
    tokensPerSec: tokensPerSecond(completion.outputTokens, completion.generationMs),
    costUsd: costUsd(completion.inputTokens, completion.outputTokens, rate),
    rateLabel: rate.label,
    rateAssumed: rate.assumed,
    provider: completion.provider,
  };
}

function sandboxParent(env: Record<string, string | undefined>): Record<string, string | undefined> {
  return { ...process.env, ...env };
}

function fallbackFor(mode: DeskMode, target: LiveTarget, env: Record<string, string | undefined>): string | undefined {
  if (mode !== "live") return undefined;
  if (target === "bedrock" && !hasBedrockToken(env)) return BEDROCK_MISSING_TOKEN;
  if (target === "openrouter" && !hasOpenRouterKey(env)) return LIVE_MISSING_KEY;
  return undefined;
}

function toView(record: RunRecord): RunView {
  return {
    id: record.id,
    mode: record.mode,
    requestedMode: record.requestedMode,
    target: record.target,
    banner: record.mode === "live" ? LIVE_BANNER : RECORDED_BANNER,
    fallback: record.fallback,
    model: record.target === "bedrock" && record.mode === "live" ? BEDROCK_MODEL_ID : MODEL_ID,
    source: record.source,
    tests: record.tests,
    baseline: {
      passed: record.baseline.passed,
      output: record.baseline.output,
      timedOut: record.baseline.timedOut,
    },
    steps: record.steps,
    status: record.status,
    cap: STEP_CAP,
  };
}

const SYSTEM_PROMPT = `You fix a single TypeScript module named solution.ts.
Reply with one unified diff inside a \`\`\`diff fence.
Only change solution.ts. Do not rewrite the tests. Do not add files.`;

function userPrompt(source: string, tests: string, lastOutput: string): string {
  return `Current solution.ts:\n\`\`\`ts\n${source}\n\`\`\`\n\nTests (solution.test.ts):\n\`\`\`ts\n${tests}\n\`\`\`\n\nLast test output:\n\`\`\`\n${lastOutput}\n\`\`\``;
}
