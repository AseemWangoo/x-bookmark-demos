import type { DeskMode, LiveTarget, ModePayload, RunView } from "../../shared/types.ts";

export async function fetchMode(signal: AbortSignal): Promise<ModePayload> {
  const response = await fetch("/api/mode", { signal });
  return read(response);
}

export async function startRun(input: {
  source: string;
  tests: string;
  mode: DeskMode;
  target: LiveTarget;
}): Promise<RunView> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "start", ...input }),
  });
  return read(response);
}

export async function stepRun(runId: string): Promise<RunView> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "step", runId }),
  });
  return read(response);
}

async function read<T>(response: Response): Promise<T> {
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status}).`);
  return body;
}
