import type { Subprocess } from "bun";

import {
  decodeRpcLines,
  encodeRpc,
  extractToolText,
  isRpcFailure,
  type JsonRpcId,
} from "../../shared/mcp.ts";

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

  async initialize(): Promise<void> {
    const result = await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "bloodwright-agent-diff", version: "0.0.0" },
    });
    if (!result || typeof result !== "object") throw new Error("MCP initialize returned no result");
    this.#proc.stdin.write(
      encodeRpc({ jsonrpc: "2.0", method: "notifications/initialized" }),
    );
    await this.#proc.stdin.flush();
  }

  async call(name: string, args: Record<string, unknown> = {}): Promise<string> {
    const result = await this.request("tools/call", { name, arguments: args });
    const extracted = extractToolText(result);
    if (extracted.isError) throw new Error(extracted.text || `${name} failed`);
    return extracted.text;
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
    if (!message || typeof message !== "object") return;
    const id = (message as { id?: JsonRpcId }).id;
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
