import { REPLAY_LABEL } from "./labels.ts";
import { assertReplayLabels, eventsInReplayOrder, type TraceEvent, type TraceFixture } from "./trace.ts";
import { buildSubagentTree, treePhase, type TreeNode } from "./tree.ts";
import type { VariableSnap } from "./trace.ts";

export type KernelStepView = {
  agentId: string;
  step: number;
  code: string;
  stdout: string;
  stderr: string;
  error: string | null;
  durationMs: number;
  kernelLabel: string;
  label: string;
};

export type CompactionView = {
  before: number;
  after: number;
  budget: number;
  summary: string;
  label: string;
};

export type ModelTurnView = {
  agentId: string;
  reasoning: string;
  content: string | null;
  finishReason: string;
  label: string;
  usageLabel?: string;
};

export type StudioView = {
  banners: string[];
  modelTurns: ModelTurnView[];
  kernelSteps: KernelStepView[];
  variables: VariableSnap[];
  meterUsed: number;
  meterBudget: number;
  meterLabel: string;
  compactions: CompactionView[];
  tree: TreeNode;
  treePhase: ReturnType<typeof treePhase>;
  finalAnswer: { text: string; label: string } | null;
  applied: number;
};

export function emptyView(budget: number, label: string): StudioView {
  const tree = buildSubagentTree([], label);
  return {
    banners: [],
    modelTurns: [],
    kernelSteps: [],
    variables: [],
    meterUsed: 0,
    meterBudget: budget,
    meterLabel: label,
    compactions: [],
    tree,
    treePhase: "idle",
    finalAnswer: null,
    applied: 0,
  };
}

export function applyEvent(view: StudioView, event: TraceEvent, history: TraceEvent[]): StudioView {
  const next: StudioView = {
    ...view,
    banners: [...view.banners],
    modelTurns: [...view.modelTurns],
    kernelSteps: [...view.kernelSteps],
    variables: [...view.variables],
    compactions: [...view.compactions],
    applied: view.applied + 1,
  };
  switch (event.type) {
    case "banner":
      next.banners.push(event.text);
      break;
    case "model":
      next.modelTurns.push({
        agentId: event.agentId,
        reasoning: event.reasoning,
        content: event.content,
        finishReason: event.finishReason,
        label: event.label,
        usageLabel: event.usageLabel,
      });
      break;
    case "kernel":
      next.kernelSteps.push({
        agentId: event.agentId,
        step: event.step,
        code: event.code,
        stdout: event.stdout,
        stderr: event.stderr,
        error: event.error,
        durationMs: event.durationMs,
        kernelLabel: event.kernelLabel,
        label: event.label,
      });
      break;
    case "variables":
      next.variables = event.variables;
      break;
    case "meter":
      next.meterUsed = event.used;
      next.meterBudget = event.budget;
      next.meterLabel = event.label;
      break;
    case "compaction":
      next.compactions.push({
        before: event.before,
        after: event.after,
        budget: event.budget,
        summary: event.summary,
        label: event.label,
      });
      next.meterUsed = event.after;
      next.meterBudget = event.budget;
      break;
    case "final":
      next.finalAnswer = { text: event.answer, label: event.label };
      break;
    case "spawn":
    case "merge":
    case "agent_status":
      break;
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
  next.tree = buildSubagentTree(history, event.label);
  if (next.finalAnswer) next.tree = { ...next.tree, status: "done" };
  next.treePhase = treePhase(next.tree);
  return next;
}

export function replayFixture(fixture: TraceFixture, budget: number): { order: TraceEvent[]; view: StudioView } {
  assertReplayLabels(fixture);
  const order = eventsInReplayOrder(fixture);
  let view = emptyView(budget, REPLAY_LABEL);
  const history: TraceEvent[] = [];
  for (const event of order) {
    history.push(event);
    view = applyEvent(view, event, history);
  }
  return { order, view };
}
