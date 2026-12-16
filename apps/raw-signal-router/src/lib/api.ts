import type { DecideHit, RunMode, StatusPayload } from "../../shared/types.ts";

export async function fetchStatus(): Promise<StatusPayload> {
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error(await errorText(response, "Status check failed."));
  return response.json() as Promise<StatusPayload>;
}

export async function postDecide(body: {
  mode: RunMode;
  sample?: string;
  file?: { name: string; mime: string; dataBase64: string };
}): Promise<DecideHit> {
  const response = await fetch("/api/decide", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as DecideHit & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Decide failed.");
  return payload;
}

async function errorText(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? fallback;
  } catch {
    return fallback;
  }
}
