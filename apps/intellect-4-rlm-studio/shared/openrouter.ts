import { LIVE_LABEL, MODEL_ID, OPENROUTER_URL, type Effort } from "./labels.ts";
import { HARNESS_TOOLS } from "./tools.ts";
import { usageSchema, type UsageInfo } from "./trace.ts";

export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  reasoning?: string | null;
  reasoning_details?: unknown;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ParsedCompletion = {
  content: string | null;
  reasoning: string | null;
  reasoning_details: unknown;
  tool_calls: ToolCall[];
  finish_reason: string | null;
  usage: UsageInfo | null;
  assistantMessage: ChatMessage;
  label: typeof LIVE_LABEL;
};

export type LiveSuccess = { ok: true; parsed: ParsedCompletion };
export type LiveFailure = {
  ok: false;
  status: number | "network";
  message: string;
  offerReplay: true;
};
export type LiveResult = LiveSuccess | LiveFailure;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const ERROR_STATUSES = new Set([401, 402, 403, 404, 429]);

export function buildChatBody(options: {
  messages: ChatMessage[];
  effort: Effort;
}): Record<string, unknown> {
  return {
    model: MODEL_ID,
    messages: options.messages,
    tools: HARNESS_TOOLS,
    reasoning: { effort: options.effort },
  };
}

export function assistantTurnForLoop(message: {
  content?: string | null;
  reasoning?: string | null;
  reasoning_details?: unknown;
  tool_calls?: ToolCall[];
}): ChatMessage {
  const turn: ChatMessage = {
    role: "assistant",
    content: message.content ?? null,
  };
  if (message.reasoning !== undefined) turn.reasoning = message.reasoning;
  if (message.reasoning_details !== undefined) turn.reasoning_details = message.reasoning_details;
  if (message.tool_calls !== undefined) turn.tool_calls = message.tool_calls;
  return turn;
}

export function toolResultMessage(toolCallId: string, content: string): ChatMessage {
  return { role: "tool", tool_call_id: toolCallId, content };
}

export function parseCompletion(raw: unknown): ParsedCompletion {
  if (!isRecord(raw)) throw new Error("OpenRouter response is not an object.");
  const choices = raw.choices;
  if (!Array.isArray(choices) || choices.length === 0 || !isRecord(choices[0])) {
    throw new Error("OpenRouter response has no choices[0].");
  }
  const choice = choices[0];
  const message = isRecord(choice.message) ? choice.message : {};
  const tool_calls = parseToolCalls(message.tool_calls);
  const usageParsed = usageSchema.safeParse(raw.usage);
  const content = typeof message.content === "string" ? message.content : message.content === null ? null : null;
  const reasoning = typeof message.reasoning === "string" ? message.reasoning : null;
  const finish_reason = typeof choice.finish_reason === "string" ? choice.finish_reason : null;
  const assistantMessage = assistantTurnForLoop({
    content,
    reasoning,
    reasoning_details: message.reasoning_details,
    tool_calls,
  });
  return {
    content,
    reasoning,
    reasoning_details: message.reasoning_details,
    tool_calls,
    finish_reason,
    usage: usageParsed.success ? usageParsed.data : null,
    assistantMessage,
    label: LIVE_LABEL,
  };
}

export async function callOpenRouter(options: {
  apiKey: string;
  messages: ChatMessage[];
  effort: Effort;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<LiveResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const body = buildChatBody({ messages: options.messages, effort: options.effort });
  let response: Response;
  try {
    response = await fetchImpl(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Network error calling OpenRouter.";
    return {
      ok: false,
      status: "network",
      message: redact(message, options.apiKey),
      offerReplay: true,
    };
  }

  const text = await response.text();
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      message: redact(errorMessage(response.status, text), options.apiKey),
      offerReplay: true,
    };
  }

  try {
    const parsed = parseCompletion(JSON.parse(text) as unknown);
    return { ok: true, parsed };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Could not parse OpenRouter response.";
    return { ok: false, status: response.status, message: redact(message, options.apiKey), offerReplay: true };
  }
}

export function mapLiveError(status: number | "network", bodyText = ""): string {
  if (status === "network") return "Network error calling OpenRouter. Replay is still available.";
  if (ERROR_STATUSES.has(status)) {
    return `${status}: ${extractError(bodyText) || statusText(status)}. Replay is still available.`;
  }
  return `${status}: ${extractError(bodyText) || "OpenRouter request failed."} Replay is still available.`;
}

function errorMessage(status: number, bodyText: string): string {
  return mapLiveError(status, bodyText);
}

function statusText(status: number): string {
  switch (status) {
    case 401:
      return "Unauthorized";
    case 402:
      return "Payment required";
    case 403:
      return "Forbidden";
    case 404:
      return "Not found";
    case 429:
      return "Rate limited";
    default:
      return "Request failed";
  }
}

function extractError(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as unknown;
    if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.message === "string") {
      return parsed.error.message;
    }
  } catch {
    // keep the raw text short
  }
  return bodyText.slice(0, 240);
}

function parseToolCalls(raw: unknown): ToolCall[] {
  if (!Array.isArray(raw)) return [];
  const calls: ToolCall[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || !isRecord(item.function)) continue;
    if (typeof item.function.name !== "string") continue;
    const args = typeof item.function.arguments === "string" ? item.function.arguments : JSON.stringify(item.function.arguments ?? {});
    calls.push({
      id: item.id,
      type: "function",
      function: { name: item.function.name, arguments: args },
    });
  }
  return calls;
}

function redact(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join("[redacted]");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
