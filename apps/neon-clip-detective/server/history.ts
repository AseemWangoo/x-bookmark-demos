import type { FunctionResultStep } from "../shared/types.ts";

export type HistoryStep = {
  type: string;
  signature?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  call_id?: string;
  content?: unknown;
  result?: unknown;
  summary?: unknown;
};

const ECHOED = new Set(["thought", "function_call", "tool_search_call", "tool_search_result"]);

export function continueAfterTools(input: {
  stored: boolean;
  previousId?: string;
  history: HistoryStep[];
  modelSteps: HistoryStep[];
  results: FunctionResultStep[];
}): { previous_interaction_id?: string; input: unknown[]; history: HistoryStep[] } {
  const echoed = input.modelSteps.filter((step) => ECHOED.has(step.type)).map((step) => structuredClone(step));
  const history = [...input.history, ...echoed, ...input.results];
  if (input.stored && input.previousId) {
    return { previous_interaction_id: input.previousId, input: input.results, history };
  }
  return { input: history, history };
}
