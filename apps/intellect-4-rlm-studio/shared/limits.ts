export const LOOP_LIMITS = {
  maxSteps: 12,
  maxDepth: 2,
  maxSubagents: 4,
  maxCompactions: 2,
  overallTimeoutMs: 120_000,
} as const;

export const DEMO_BUDGET_TOKENS = 2_400;
export const KERNEL_TIMEOUT_MS = 4_000;
export const KERNEL_OUTPUT_CAP = 8_000;
export const KERNEL_BODY_LIMIT = 32_768;
export const KERNEL_PORT = 8787;

export type LoopCounters = {
  steps: number;
  depth: number;
  subagents: number;
  compactions: number;
  startedAt: number;
};

export type LimitHit =
  | "max_steps"
  | "max_depth"
  | "max_subagents"
  | "max_compactions"
  | "timeout";

export function checkLoopLimits(counters: LoopCounters, now = Date.now()): LimitHit | null {
  if (now - counters.startedAt >= LOOP_LIMITS.overallTimeoutMs) return "timeout";
  if (counters.steps >= LOOP_LIMITS.maxSteps) return "max_steps";
  if (counters.depth > LOOP_LIMITS.maxDepth) return "max_depth";
  if (counters.subagents > LOOP_LIMITS.maxSubagents) return "max_subagents";
  if (counters.compactions > LOOP_LIMITS.maxCompactions) return "max_compactions";
  return null;
}

export function canSpawn(counters: LoopCounters): LimitHit | null {
  if (counters.depth + 1 > LOOP_LIMITS.maxDepth) return "max_depth";
  if (counters.subagents + 1 > LOOP_LIMITS.maxSubagents) return "max_subagents";
  return checkLoopLimits(counters);
}

export function canCompact(counters: LoopCounters): LimitHit | null {
  if (counters.compactions + 1 > LOOP_LIMITS.maxCompactions) return "max_compactions";
  return checkLoopLimits(counters);
}

export function limitMessage(hit: LimitHit): string {
  switch (hit) {
    case "max_steps":
      return `Demo harness stopped: max steps (${LOOP_LIMITS.maxSteps}) reached.`;
    case "max_depth":
      return `Demo harness stopped: sub-agent depth ${LOOP_LIMITS.maxDepth} reached.`;
    case "max_subagents":
      return `Demo harness stopped: max sub-agents (${LOOP_LIMITS.maxSubagents}) reached.`;
    case "max_compactions":
      return `Demo harness stopped: max compactions (${LOOP_LIMITS.maxCompactions}) reached.`;
    case "timeout":
      return `Demo harness stopped: overall timeout (${LOOP_LIMITS.overallTimeoutMs} ms) reached.`;
    default: {
      const _exhaustive: never = hit;
      return _exhaustive;
    }
  }
}
