import type { ModeResponse, RunEvent } from "../../shared/types.ts";

export async function fetchMode(): Promise<ModeResponse> {
  const response = await fetch("/api/mode");
  if (!response.ok) throw new Error(`mode ${response.status}`);
  return (await response.json()) as ModeResponse;
}

export async function runCanvas(
  brief: string,
  replay: boolean,
  onEvent: (event: RunEvent) => void,
): Promise<void> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brief, replay }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({ error: response.statusText }))) as { error?: string };
    throw new Error(body.error ?? `run failed (${response.status})`);
  }
  if (!response.body) throw new Error("run returned no body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const dataLine = chunk.split("\n").find((line) => line.startsWith("data: "));
      if (!dataLine) continue;
      const event = JSON.parse(dataLine.slice(6)) as RunEvent;
      onEvent(event);
      if (event.type === "error") throw new Error(event.message);
    }
  }
}
