import type { RunOutputs } from "../shared/types.ts";

const runs = new Map<string, RunOutputs>();

export function putRun(id: string, outputs: RunOutputs): void {
  runs.set(id, outputs);
}

export function getRun(id: string): RunOutputs | undefined {
  return runs.get(id);
}
