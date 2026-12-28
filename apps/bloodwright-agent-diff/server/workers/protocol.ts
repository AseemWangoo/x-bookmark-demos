import type { TaskStepId } from "../../shared/task.ts";

export type WorkerStepEvent = {
  type: "step";
  id: TaskStepId;
  action: string;
  durationMs: number;
  output: string;
  checkpoint: boolean;
  isDiff: boolean;
  changed: boolean;
};

export type WorkerDoneEvent = {
  type: "done";
  confirmation: string;
  laneMode: "mcp" | "session" | "playwright";
};

export type WorkerErrorEvent = {
  type: "error";
  message: string;
};

export type WorkerEvent = WorkerStepEvent | WorkerDoneEvent | WorkerErrorEvent;

export function emit(event: WorkerEvent): void {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}
