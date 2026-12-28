import type { HealthResponse, LiveEvent, RunResult } from "../../shared/types.ts";

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch("/api/health");
  if (!response.ok) throw new Error(`health ${response.status}`);
  return (await response.json()) as HealthResponse;
}

export async function runComparison(
  runs: 1 | 3,
  onEvent: (event: LiveEvent) => void,
): Promise<RunResult> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runs }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({ error: response.statusText }))) as { error?: string };
    throw new Error(body.error ?? `run failed (${response.status})`);
  }
  if (!response.body) throw new Error("run returned no body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: RunResult | null = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as LiveEvent;
      onEvent(event);
      if (event.type === "run_complete") result = event.result;
      if (event.type === "error") throw new Error(event.message);
    }
  }
  if (!result) throw new Error("comparison ended without a result");
  return result;
}
