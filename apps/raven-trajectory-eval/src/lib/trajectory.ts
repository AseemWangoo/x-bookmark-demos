export type TrajectoryFormat =
  | "openai-chat"
  | "langsmith"
  | "openai-responses"
  | "anthropic"
  | "atif";

export type Detection =
  | { ok: true; format: TrajectoryFormat; state: unknown }
  | { ok: false; error: string };

export type TimelineKind = "turn" | "tool_call" | "tool_result";

export type TimelineItem = {
  id: string;
  number: number;
  messageIndex: number;
  kind: TimelineKind;
  role: string;
  title: string;
  body: string;
  toolCallIndex?: number;
};

const CHAT_ROLES = new Set(["system", "user", "assistant", "tool", "developer"]);
const SMITH_ROLES = new Set(["system", "human", "ai", "tool"]);
const DUMP_TYPES = new Set([
  "human",
  "ai",
  "system",
  "tool",
  "HumanMessage",
  "AIMessage",
  "SystemMessage",
  "ToolMessage",
]);
const RESPONSE_TYPES = new Set([
  "function_call",
  "function_call_output",
  "reasoning",
  "web_search_call",
  "computer_call",
  "computer_call_output",
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseTrajectoryText(text: string): Detection {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: "Paste a trajectory JSON document." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Trajectory is not valid JSON." };
  }
  return detectFormat(parsed);
}

export function detectFormat(state: unknown): Detection {
  if (Array.isArray(state)) return detectList(state, state);
  if (!isRecord(state)) {
    return { ok: false, error: "Trajectory must be a JSON object or array." };
  }
  if (Array.isArray(state.steps) && !Array.isArray(state.messages) && !Array.isArray(state.input)) {
    if (state.steps.length === 0) return { ok: false, error: "ATIF steps array is empty." };
    if (!state.steps.every(isRecord)) {
      return { ok: false, error: "ATIF steps must be objects." };
    }
    return { ok: true, format: "atif", state };
  }
  if (Array.isArray(state.input) && !Array.isArray(state.messages)) {
    return detectList(state.input, state);
  }
  if (Array.isArray(state.messages)) {
    const listed = detectList(state.messages, state);
    if (!listed.ok) return listed;
    if (typeof state.system === "string" && listed.format === "openai-chat" && hasAnthropicBlockList(state.messages)) {
      return { ok: true, format: "anthropic", state };
    }
    if (listed.format === "openai-chat" && hasAnthropicBlockList(state.messages)) {
      return { ok: true, format: "anthropic", state };
    }
    return listed;
  }
  if (isNativeDump(state)) {
    return nativeDumpError();
  }
  return {
    ok: false,
    error:
      "Unrecognized trajectory. Expected Chat Completions messages, a LangSmith trajectory, an OpenAI Responses list, Anthropic messages, or an ATIF object with steps.",
  };
}

export function formatLabel(format: TrajectoryFormat): string {
  switch (format) {
    case "openai-chat":
      return "OpenAI Chat Completions";
    case "langsmith":
      return "LangSmith trajectory";
    case "openai-responses":
      return "OpenAI Responses";
    case "anthropic":
      return "Anthropic Messages";
    case "atif":
      return "ATIF";
    default: {
      const exhaustive: never = format;
      return exhaustive;
    }
  }
}

export function timelineFromState(state: unknown): TimelineItem[] {
  const detected = detectFormat(state);
  if (!detected.ok) return [];
  return buildTimeline(detected.format, detected.state);
}

export function renderedText(item: TimelineItem): string {
  return item.title ? `${item.title}\n${item.body}` : item.body;
}

function detectList(items: unknown[], state: unknown): Detection {
  if (items.length === 0) return { ok: false, error: "Trajectory is empty." };
  if (!items.every(isRecord)) {
    return { ok: false, error: "Every trajectory item must be an object." };
  }
  if (items.some(isNativeDump)) return nativeDumpError();

  const roles = items.map((item) => item.role).filter((role): role is string => typeof role === "string");
  if (roles.some((role) => role === "human" || role === "ai")) {
    if (roles.length === items.length && roles.every((role) => SMITH_ROLES.has(role))) {
      return { ok: true, format: "langsmith", state };
    }
    return { ok: false, error: "LangSmith trajectory has a message with an unsupported role." };
  }
  if (hasAnthropicBlockList(items) || items.some((item) => item.type === "tool_use" || item.type === "tool_result")) {
    return { ok: true, format: "anthropic", state };
  }
  const types = items.map((item) => item.type).filter((kind): kind is string => typeof kind === "string");
  if (types.some((kind) => RESPONSE_TYPES.has(kind)) || items.every((item) => item.type === "message" && typeof item.role === "string")) {
    return { ok: true, format: "openai-responses", state };
  }
  if (roles.length === items.length && roles.every((role) => CHAT_ROLES.has(role))) {
    return { ok: true, format: "openai-chat", state };
  }
  return {
    ok: false,
    error: "Unrecognized message list. A plain list of user and assistant messages is read as Chat Completions.",
  };
}

function nativeDumpError(): Detection {
  return {
    ok: false,
    error:
      "LangChain native dump uses type instead of role and is rejected (422). Send OpenAI Chat Completions messages.",
  };
}

function isNativeDump(value: Record<string, unknown>): boolean {
  return typeof value.type === "string" && DUMP_TYPES.has(value.type) && typeof value.role !== "string";
}

function hasAnthropicBlockList(items: unknown[]): boolean {
  return items.some((item) => isRecord(item) && hasAnthropicBlock(item));
}

function hasAnthropicBlock(message: Record<string, unknown>): boolean {
  if (!Array.isArray(message.content)) return false;
  return message.content.some(
    (part) => isRecord(part) && (part.type === "tool_use" || part.type === "tool_result"),
  );
}

function buildTimeline(format: TrajectoryFormat, state: unknown): TimelineItem[] {
  switch (format) {
    case "openai-chat":
      return numberItems(chatItems(messageList(state)));
    case "langsmith":
      return numberItems(smithItems(messageList(state)));
    case "openai-responses":
      return numberItems(responseItems(inputList(state)));
    case "anthropic":
      return numberItems(anthropicItems(messageList(state)));
    case "atif":
      return numberItems(atifItems(state));
    default: {
      const exhaustive: never = format;
      return exhaustive;
    }
  }
}

function messageList(state: unknown): Record<string, unknown>[] {
  if (Array.isArray(state)) return state.filter(isRecord);
  if (isRecord(state) && Array.isArray(state.messages)) return state.messages.filter(isRecord);
  return [];
}

function inputList(state: unknown): Record<string, unknown>[] {
  if (Array.isArray(state)) return state.filter(isRecord);
  if (isRecord(state) && Array.isArray(state.input)) return state.input.filter(isRecord);
  return [];
}

function numberItems(items: Omit<TimelineItem, "number">[]): TimelineItem[] {
  return items.map((item, index) => ({ ...item, number: index + 1 }));
}

function chatItems(messages: Record<string, unknown>[]): Omit<TimelineItem, "number">[] {
  const items: Omit<TimelineItem, "number">[] = [];
  messages.forEach((message, index) => {
    const role = typeof message.role === "string" ? message.role : "message";
    if (role === "tool") {
      items.push({
        id: `m${index}-result`,
        messageIndex: index,
        kind: "tool_result",
        role,
        title: "tool result",
        body: textFromContent(message.content),
      });
      return;
    }
    const calls = toolCalls(message);
    const text = textFromContent(message.content);
    if (text.length > 0 || calls.length === 0) {
      items.push({
        id: `m${index}-turn`,
        messageIndex: index,
        kind: "turn",
        role,
        title: role,
        body: text,
      });
    }
    calls.forEach((call, callIndex) => {
      items.push({
        id: `m${index}-call-${callIndex}`,
        messageIndex: index,
        kind: "tool_call",
        role,
        title: `tool call ${call.name}`,
        body: call.arguments,
        toolCallIndex: callIndex,
      });
    });
  });
  return items;
}

function smithItems(messages: Record<string, unknown>[]): Omit<TimelineItem, "number">[] {
  const items: Omit<TimelineItem, "number">[] = [];
  messages.forEach((message, index) => {
    const role = typeof message.role === "string" ? message.role : "message";
    if (role === "tool") {
      items.push({
        id: `m${index}-result`,
        messageIndex: index,
        kind: "tool_result",
        role,
        title: "tool result",
        body: textFromContent(message.content),
      });
      return;
    }
    const blocks = Array.isArray(message.content) ? message.content.filter(isRecord) : [];
    const calls = blocks.flatMap((block, blockIndex) => {
      if (block.type !== "tool_call") return [];
      const name = typeof block.name === "string" ? block.name : "tool";
      const args = block.args ?? block.arguments;
      return [{ blockIndex, name, arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}) }];
    });
    const text = textFromContent(message.content);
    if (text.length > 0 || calls.length === 0) {
      items.push({
        id: `m${index}-turn`,
        messageIndex: index,
        kind: "turn",
        role,
        title: role,
        body: text,
      });
    }
    calls.forEach((call) => {
      items.push({
        id: `m${index}-call-${call.blockIndex}`,
        messageIndex: index,
        kind: "tool_call",
        role,
        title: `tool call ${call.name}`,
        body: call.arguments,
        toolCallIndex: call.blockIndex,
      });
    });
  });
  return items;
}

function anthropicItems(messages: Record<string, unknown>[]): Omit<TimelineItem, "number">[] {
  const items: Omit<TimelineItem, "number">[] = [];
  messages.forEach((message, index) => {
    const role = typeof message.role === "string" ? message.role : "message";
    const blocks = Array.isArray(message.content) ? message.content.filter(isRecord) : [];
    const uses = blocks.flatMap((block, blockIndex) => {
      if (block.type !== "tool_use") return [];
      const name = typeof block.name === "string" ? block.name : "tool";
      return [{ blockIndex, name, arguments: JSON.stringify(block.input ?? {}) }];
    });
    const results = blocks.filter((block) => block.type === "tool_result");
    const text = textFromContent(message.content);
    if (results.length > 0 && uses.length === 0) {
      const resultText = results
        .map((block) => textFromContent(block.content))
        .filter((part) => part.length > 0)
        .join("\n");
      items.push({
        id: `m${index}-result`,
        messageIndex: index,
        kind: "tool_result",
        role,
        title: "tool result",
        body: resultText || text,
      });
      if (text.length > 0 && resultText.length > 0 && text !== resultText) {
        items.push({
          id: `m${index}-turn`,
          messageIndex: index,
          kind: "turn",
          role,
          title: role,
          body: text,
        });
      }
      return;
    }
    if (text.length > 0 || uses.length === 0) {
      items.push({
        id: `m${index}-turn`,
        messageIndex: index,
        kind: "turn",
        role,
        title: role,
        body: text,
      });
    }
    uses.forEach((call) => {
      items.push({
        id: `m${index}-call-${call.blockIndex}`,
        messageIndex: index,
        kind: "tool_call",
        role,
        title: `tool call ${call.name}`,
        body: call.arguments,
        toolCallIndex: call.blockIndex,
      });
    });
  });
  return items;
}

function responseItems(itemsIn: Record<string, unknown>[]): Omit<TimelineItem, "number">[] {
  const items: Omit<TimelineItem, "number">[] = [];
  itemsIn.forEach((item, index) => {
    const kind = typeof item.type === "string" ? item.type : "";
    if (kind === "function_call") {
      const name = typeof item.name === "string" ? item.name : "tool";
      const args = typeof item.arguments === "string" ? item.arguments : JSON.stringify(item.arguments ?? {});
      items.push({
        id: `m${index}-call-0`,
        messageIndex: index,
        kind: "tool_call",
        role: "assistant",
        title: `tool call ${name}`,
        body: args,
        toolCallIndex: 0,
      });
      return;
    }
    if (kind === "function_call_output") {
      const output = typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? "");
      items.push({
        id: `m${index}-result`,
        messageIndex: index,
        kind: "tool_result",
        role: "tool",
        title: "tool result",
        body: output,
      });
      return;
    }
    const role = typeof item.role === "string" ? item.role : kind || "item";
    items.push({
      id: `m${index}-turn`,
      messageIndex: index,
      kind: "turn",
      role,
      title: role,
      body: textFromContent(item.content ?? item.output ?? item.text),
    });
  });
  return items;
}

function atifItems(state: unknown): Omit<TimelineItem, "number">[] {
  if (!isRecord(state) || !Array.isArray(state.steps)) return [];
  return state.steps.filter(isRecord).map((step, index) => {
    const action = typeof step.action === "string" ? step.action : `step ${index + 1}`;
    return {
      id: `step-${index}`,
      messageIndex: index,
      kind: "turn" as const,
      role: "step",
      title: action,
      body: JSON.stringify(step),
    };
  });
}

function toolCalls(message: Record<string, unknown>): { name: string; arguments: string }[] {
  if (!Array.isArray(message.tool_calls)) return [];
  return message.tool_calls.filter(isRecord).map((call) => {
    const fn = isRecord(call.function) ? call.function : call;
    const name = typeof fn.name === "string" ? fn.name : "tool";
    const args = fn.arguments ?? fn.args;
    return {
      name,
      arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}),
    };
  });
}

function textFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (typeof content === "number" || typeof content === "boolean") return String(content);
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (!isRecord(part)) return "";
        if (part.type === "tool_use" || part.type === "tool_call" || part.type === "tool_result") return "";
        if (typeof part.text === "string") return part.text;
        if (typeof part.content === "string") return part.content;
        return "";
      })
      .filter((part) => part.length > 0)
      .join("\n");
  }
  return "";
}
