import { redactSecret } from "./key.ts";
import { DECISIONS_URL, FALLBACK_MODEL, PRIMARY_MODEL } from "./labels.ts";
import type { QuestionMap } from "./questions.ts";
import { parseDecisionsResponse, type DecisionsResponse } from "./schema.ts";
import { isRecord } from "./trajectory.ts";

export type LiveSuccess = {
  ok: true;
  modelUsed: string;
  fellBack: boolean;
  latencyMs: number;
  body: DecisionsResponse;
};

export type LiveFailure = {
  ok: false;
  status: number | "network";
  message: string;
  offerRecorded: true;
};

export type LiveResult = LiveSuccess | LiveFailure;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function callDecisions(options: {
  apiKey: string;
  state: unknown;
  questions: QuestionMap;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<LiveResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const started = performance.now();
  const first = await postDecision(fetchImpl, options, PRIMARY_MODEL);
  if (first.kind === "network") return networkFailure(first.message, options.apiKey);
  if (first.kind === "http" && isUnknownModel(first.status, first.message)) {
    const second = await postDecision(fetchImpl, options, FALLBACK_MODEL);
    if (second.kind === "network") return networkFailure(second.message, options.apiKey);
    if (second.kind === "http") {
      return {
        ok: false,
        status: second.status,
        message: redactSecret(
          `${second.message} Tried ${PRIMARY_MODEL}, then ${FALLBACK_MODEL}.`,
          options.apiKey,
        ),
        offerRecorded: true,
      };
    }
    return success(second.body, FALLBACK_MODEL, true, started);
  }
  if (first.kind === "http") {
    return {
      ok: false,
      status: first.status,
      message: redactSecret(first.message, options.apiKey),
      offerRecorded: true,
    };
  }
  return success(first.body, PRIMARY_MODEL, false, started);
}

function success(body: DecisionsResponse, modelUsed: string, fellBack: boolean, started: number): LiveSuccess {
  return {
    ok: true,
    modelUsed,
    fellBack,
    latencyMs: Math.max(0, Math.round(performance.now() - started)),
    body,
  };
}

function networkFailure(message: string, apiKey: string): LiveFailure {
  return {
    ok: false,
    status: "network",
    message: redactSecret(message || "Network error calling the Decisions API.", apiKey),
    offerRecorded: true,
  };
}

async function postDecision(
  fetchImpl: FetchLike,
  options: { apiKey: string; state: unknown; questions: QuestionMap; signal?: AbortSignal },
  model: string,
): Promise<
  | { kind: "ok"; body: DecisionsResponse }
  | { kind: "http"; status: number; message: string }
  | { kind: "network"; message: string }
> {
  let response: Response;
  try {
    response = await fetchImpl(DECISIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        state: options.state,
        questions: options.questions,
      }),
      signal: options.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error calling the Decisions API.";
    return { kind: "network", message };
  }
  const payload = await readBody(response);
  if (!response.ok) {
    return { kind: "http", status: response.status, message: errorMessage(response.status, payload) };
  }
  const parsed = parseDecisionsResponse(payload);
  if (!parsed.ok) return { kind: "http", status: response.status, message: parsed.error };
  return { kind: "ok", body: parsed.data };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 500) };
  }
}

export function isUnknownModel(status: number, message: string): boolean {
  return status === 404 && /unknown model/i.test(message);
}

export function errorMessage(status: number, body: unknown): string {
  const fromBody = messageFromBody(body);
  if (fromBody) return fromBody;
  switch (status) {
    case 401:
      return "401 Unauthorized. The OpenRouter key was rejected.";
    case 402:
      return "402 Payment required. The OpenRouter account has no credits.";
    case 403:
      return "403 Forbidden. The key is disabled or blocked.";
    case 404:
      return "404 Not found.";
    case 413:
      return "413 The trajectory is too large.";
    case 422:
      return "422 The trajectory or questions were rejected.";
    case 429:
      return "429 Rate limited. Wait and try again.";
    default:
      return `Decisions API returned ${status}.`;
  }
}

function messageFromBody(body: unknown): string | null {
  if (!isRecord(body)) return null;
  if (isRecord(body.error) && typeof body.error.message === "string" && body.error.message.trim()) {
    return body.error.message.trim();
  }
  if (typeof body.message === "string" && body.message.trim()) return body.message.trim();
  return null;
}
