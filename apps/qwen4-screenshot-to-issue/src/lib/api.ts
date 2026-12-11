import { assertNever, type ServerEvent, type StatusPayload } from "../../shared/types.ts";
import type { DraftRequest } from "../../shared/schema.ts";

export async function fetchStatus(): Promise<StatusPayload> {
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error("Status check failed.");
  return response.json() as Promise<StatusPayload>;
}

export async function streamDraft(
  body: DraftRequest,
  onEvent: (event: ServerEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/draft", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? `Draft failed (${response.status}).`);
  }
  if (!response.body) throw new Error("Draft response was empty.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const next = await reader.read();
      if (next.done) break;
      buffer += decoder.decode(next.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) dispatch(line, onEvent);
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatch(buffer, onEvent);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // already released
    }
  }
}

function dispatch(line: string, onEvent: (event: ServerEvent) => void): void {
  const trimmed = line.trim();
  if (!trimmed) return;
  const event = JSON.parse(trimmed) as ServerEvent;
  switch (event.type) {
    case "meta":
    case "delta":
    case "draft":
    case "meter":
    case "notice":
    case "error":
    case "done":
      onEvent(event);
      return;
    default:
      assertNever(event);
  }
}
