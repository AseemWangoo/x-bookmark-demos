import type { Subprocess } from "bun";

import {
  decodeRpcLines,
  encodeRpc,
  extractToolResult,
  isRpcFailure,
  matchRpcId,
  type ExtractedToolResult,
  type JsonRpcId,
} from "../shared/mcp.ts";

export type McpTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export class McpClient {
  #proc: Subprocess<"pipe", "pipe", "pipe">;
  #nextId = 1;
  #buffer = "";
  #pending = new Map<JsonRpcId, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  #closed = false;
  #reader: Promise<void>;

  constructor(proc: Subprocess<"pipe", "pipe", "pipe">) {
    this.#proc = proc;
    this.#reader = this.#readLoop();
  }

  async initialize(clientName: string): Promise<{ name: string; version: string; instructions: string }> {
    const result = await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: clientName, version: "0.0.0" },
    });
    if (!result || typeof result !== "object") throw new Error("MCP initialize returned no result");
    this.#proc.stdin.write(encodeRpc({ jsonrpc: "2.0", method: "notifications/initialized" }));
    await this.#proc.stdin.flush();
    const record = result as {
      serverInfo?: { name?: string; version?: string };
      instructions?: string;
    };
    return {
      name: record.serverInfo?.name ?? "bleed",
      version: record.serverInfo?.version ?? "unknown",
      instructions: record.instructions ?? "",
    };
  }

  async listTools(): Promise<McpTool[]> {
    const result = await this.request("tools/list", {});
    if (!result || typeof result !== "object") throw new Error("tools/list returned no result");
    const tools = (result as { tools?: unknown }).tools;
    if (!Array.isArray(tools)) throw new Error("tools/list has no tools array");
    return tools as McpTool[];
  }

  async call(name: string, args: Record<string, unknown> = {}): Promise<ExtractedToolResult> {
    const result = await this.request("tools/call", { name, arguments: args });
    const extracted = extractToolResult(result);
    if (extracted.isError) throw new Error(extracted.text || `${name} failed`);
    return extracted;
  }

  async request(method: string, params?: unknown): Promise<unknown> {
    const id = this.#nextId++;
    const payload = encodeRpc({ jsonrpc: "2.0", id, method, params });
    const waiter = new Promise<unknown>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
    });
    this.#proc.stdin.write(payload);
    await this.#proc.stdin.flush();
    return waiter;
  }

  async close(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    try {
      this.#proc.stdin.end();
    } catch {
      // already closed
    }
    this.#proc.kill();
    await this.#proc.exited;
    await this.#reader.catch(() => {});
  }

  async #readLoop(): Promise<void> {
    const decoder = new TextDecoder();
    try {
      for await (const chunk of this.#proc.stdout) {
        this.#buffer += decoder.decode(chunk, { stream: true });
        const decoded = decodeRpcLines(this.#buffer);
        this.#buffer = decoded.rest;
        for (const message of decoded.messages) this.#dispatch(message);
      }
    } catch (error) {
      this.#failAll(error instanceof Error ? error : new Error(String(error)));
    }
    this.#failAll(new Error("MCP server closed stdout"));
  }

  #dispatch(message: unknown): void {
    const id = matchRpcId(message);
    if (id === undefined) return;
    const pending = this.#pending.get(id);
    if (!pending) return;
    this.#pending.delete(id);
    if (isRpcFailure(message)) {
      pending.reject(new Error(message.error.message));
      return;
    }
    pending.resolve((message as { result: unknown }).result);
  }

  #failAll(error: Error): void {
    for (const pending of this.#pending.values()) pending.reject(error);
    this.#pending.clear();
  }
}

export function spawnBleedMcp(cli: string, projectsDir: string): Subprocess<"pipe", "pipe", "pipe"> {
  return Bun.spawn([cli, "mcp", "--renderer", "auto", "--projects-dir", projectsDir], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    cwd: projectsDir,
  });
}
