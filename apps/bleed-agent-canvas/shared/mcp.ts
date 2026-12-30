export type JsonRpcId = string | number;

export type JsonRpcFailure = {
  jsonrpc: "2.0";
  id: JsonRpcId | null;
  error: { code: number; message: string };
};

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

export function isRpcFailure(message: unknown): message is JsonRpcFailure {
  return Boolean(
    message &&
      typeof message === "object" &&
      "error" in message &&
      (message as JsonRpcFailure).error &&
      typeof (message as JsonRpcFailure).error.message === "string",
  );
}

export type McpContentBlock = {
  type?: unknown;
  text?: unknown;
  data?: unknown;
  mimeType?: unknown;
};

export type ExtractedToolResult = {
  text: string;
  isError: boolean;
  imageBase64: string | null;
  imageMime: string | null;
};

export function extractToolResult(result: unknown): ExtractedToolResult {
  if (!result || typeof result !== "object") {
    throw new Error("MCP tool result is not an object");
  }
  const record = result as { content?: unknown; isError?: unknown };
  if (!Array.isArray(record.content)) {
    throw new Error("MCP tool result has no content array");
  }
  const texts: string[] = [];
  let imageBase64: string | null = null;
  let imageMime: string | null = null;
  for (const block of record.content) {
    if (!block || typeof block !== "object") continue;
    const item = block as McpContentBlock;
    if (item.type === "text" && typeof item.text === "string") texts.push(item.text);
    if (item.type === "image" && typeof item.data === "string") {
      imageBase64 = item.data;
      imageMime = typeof item.mimeType === "string" ? item.mimeType : "image/png";
    }
  }
  return {
    text: texts.join("\n"),
    isError: record.isError === true,
    imageBase64,
    imageMime,
  };
}

export function matchRpcId(message: unknown): JsonRpcId | undefined {
  if (!message || typeof message !== "object") return undefined;
  const id = (message as { id?: JsonRpcId }).id;
  return id;
}
