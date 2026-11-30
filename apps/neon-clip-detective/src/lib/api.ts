import type { AskView, ModePayload } from "../../shared/types.ts";
import type { Fixture } from "../../shared/catalog.ts";

export type FixtureSummary = Pick<
  Fixture,
  "id" | "kind" | "title" | "mimeType" | "src" | "poster" | "captions" | "durationSec" | "pageCount" | "transcript" | "question"
>;

export async function fetchMode(signal: AbortSignal): Promise<ModePayload> {
  const response = await fetch("/api/mode", { signal });
  if (!response.ok) throw new Error("Mode is unavailable.");
  return (await response.json()) as ModePayload;
}

export async function fetchFixtures(signal: AbortSignal): Promise<FixtureSummary[]> {
  const response = await fetch("/api/fixtures", { signal });
  if (!response.ok) throw new Error("Fixtures are unavailable.");
  const body = (await response.json()) as { fixtures: FixtureSummary[] };
  return body.fixtures;
}

export async function askClip(body: {
  question: string;
  mode: "recorded" | "live";
  fixtureId?: string;
  upload?: {
    name: string;
    mimeType: string;
    dataBase64: string;
    durationSec?: number;
    pageCount?: number;
  };
}): Promise<AskView> {
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as AskView & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Ask failed.");
  return payload;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read that file."));
        return;
      }
      const comma = reader.result.indexOf(",");
      resolve(comma >= 0 ? reader.result.slice(comma + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}
