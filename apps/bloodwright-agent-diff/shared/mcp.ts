export type JsonRpcId = string | number;

export type JsonRpcRequest = {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: unknown;
};

export type JsonRpcSuccess = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result: unknown;
};

export type JsonRpcFailure = {
  jsonrpc: "2.0";
  id: JsonRpcId | null;
  error: { code: number; message: string };
};

export type JsonRpcMessage = JsonRpcSuccess | JsonRpcFailure | JsonRpcRequest;

export function encodeRpc(message: unknown): string {
  return `${JSON.stringify(message)}\n`;
}

export function decodeRpcLines(buffer: string): { messages: unknown[]; rest: string } {
  const messages: unknown[] = [];
  let rest = buffer;
  while (true) {
    const newline = rest.indexOf("\n");
    if (newline === -1) break;
    const line = rest.slice(0, newline).trim();
    rest = rest.slice(newline + 1);
    if (!line) continue;
    messages.push(JSON.parse(line) as unknown);
  }
  return { messages, rest };
}

export function extractToolText(result: unknown): { text: string; isError: boolean } {
  if (!result || typeof result !== "object") {
    throw new Error("MCP tool result is not an object");
  }
  const record = result as { content?: unknown; isError?: unknown };
  if (!Array.isArray(record.content)) {
    throw new Error("MCP tool result has no content array");
  }
  const texts: string[] = [];
  for (const block of record.content) {
    if (!block || typeof block !== "object") continue;
    const item = block as { type?: unknown; text?: unknown };
    if (item.type === "text" && typeof item.text === "string") texts.push(item.text);
  }
  return { text: texts.join("\n"), isError: record.isError === true };
}

export function isRpcFailure(message: unknown): message is JsonRpcFailure {
  return Boolean(
    message &&
      typeof message === "object" &&
      "error" in message &&
      (message as JsonRpcFailure).error &&
      typeof (message as JsonRpcFailure).error.message === "string",
  );
}
