import type { DeskEvent, ModePayload, RunMode, TaskPayload, Harness } from "../../shared/types.ts";

export async function fetchMode(signal?: AbortSignal): Promise<ModePayload> {
  const response = await fetch("/api/mode", { signal });
  if (!response.ok) throw new Error("mode request failed");
  return response.json() as Promise<ModePayload>;
}

export async function fetchTask(signal?: AbortSignal): Promise<TaskPayload> {
  const response = await fetch("/api/task", { signal });
  if (!response.ok) throw new Error("task request failed");
  return response.json() as Promise<TaskPayload>;
}

export async function streamRun(
  body: { harness: Harness; mode: RunMode },
  onEvent: (event: DeskEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    const text = await response.text();
    throw new Error(text || `run failed (${response.status})`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    buffer += decoder.decode(next.value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const line = chunk.split("\n").find((entry) => entry.startsWith("data:"));
      if (!line) continue;
      onEvent(JSON.parse(line.slice(5).trim()) as DeskEvent);
    }
  }
}
