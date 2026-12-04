import type { Implementation, ModePayload, OracleRunView } from "../../shared/types.ts";

export async function fetchMode(signal: AbortSignal): Promise<ModePayload> {
  const response = await fetch("/api/mode", { signal });
  if (!response.ok) throw new Error("The oracle desk API is not reachable.");
  return (await response.json()) as ModePayload;
}

export async function runOracles(implementation: Implementation): Promise<OracleRunView> {
  const response = await fetch("/api/oracles/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ implementation }),
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    if (isErrorBody(body)) throw new Error(body.error);
    throw new Error("Oracle run failed.");
  }
  return body as OracleRunView;
}

function isErrorBody(body: unknown): body is { error: string } {
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string";
}
