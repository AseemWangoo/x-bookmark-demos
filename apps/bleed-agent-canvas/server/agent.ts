import OpenAI from "openai";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";

import {
  MAX_RUN_MS,
  MAX_TOOL_CALLS,
  MODEL_TOOL_ALLOWLIST,
  assertModelToolCall,
} from "../shared/bleed.ts";
import { summarizeToolResult } from "../shared/extract.ts";
import type { RunEvent } from "../shared/types.ts";
import type { McpClient, McpTool } from "./mcp-client.ts";

const TREE_EXAMPLE =
  '{"kind":"frame","as":"card","name":"Card","x":0,"y":0,"w":480,"h":320,"fill":"#18181b","layout":{"mode":"vertical","gap":16,"pad":32},"children":[{"kind":"text","as":"title","name":"Title","text":"Hello","font":"Inter","size":32,"weight":600,"color":"#f4f4f5"}]}';

export function buildSystemPrompt(brief: string): string {
  return [
    "You design an editable Bleed document through local MCP tools.",
    `Brief: ${brief}`,
    "Start with project_create {name, path}. Then build the page with node_create_tree.",
    "Use the documented node_create_tree shape. layout must be an object, not a string.",
    `Example: ${TREE_EXAMPLE}`,
    "Use layout.mode vertical|horizontal, gap, pad, align_main, align_cross, and sizing_w/sizing_h fixed|hug|fill.",
    "Prefer a 1200×800 page frame. Use real text, not placeholders.",
    "After building: render_png, inspect the image, lint_check, and fix issues with node_update, text_set, layout_set, or style_set_fill.",
    "exec is limited to read commands: export.html, tree.outline, agent.commands.",
    "When the design looks right, stop calling tools. The server will export the final outputs.",
  ].join("\n");
}

export function toolsForModel(listed: McpTool[]): OpenAI.Responses.FunctionTool[] {
  const byName = new Map(listed.map((tool) => [tool.name, tool]));
  return MODEL_TOOL_ALLOWLIST.map((name) => {
    const tool = byName.get(name);
    if (!tool) throw new Error(`Bleed MCP is missing allowlisted tool ${name}`);
    const description =
      name === "exec"
        ? `${tool.description ?? "Execute a Bleed RPC command."} This demo only allows read commands: export.html, tree.outline, agent.commands.`
        : (tool.description ?? name);
    return {
      type: "function",
      name,
      description,
      parameters: (tool.inputSchema ?? { type: "object", properties: {} }) as Record<string, unknown>,
      strict: false,
    };
  });
}

export async function runOpenAiAgent(options: {
  apiKey: string;
  model: string;
  brief: string;
  client: McpClient;
  onEvent: (event: RunEvent) => void;
  nextIndex: () => number;
}): Promise<void> {
  const openai = new OpenAI({ apiKey: options.apiKey });
  const listed = await options.client.listTools();
  const tools = toolsForModel(listed);
  const started = Date.now();
  let calls = 0;

  let input: OpenAI.Responses.ResponseInput = [
    { role: "user", content: options.brief },
  ];

  while (true) {
    if (Date.now() - started > MAX_RUN_MS) {
      throw new Error("Run hit the 3 minute cap");
    }
    let response: OpenAI.Responses.Response;
    try {
      response = await openai.responses.create({
        model: options.model,
        instructions: buildSystemPrompt(options.brief),
        tools,
        input,
        store: false,
      });
    } catch (error) {
      throw wrapOpenAiError(error);
    }

    input.push(...toResponseInputItems(response.output));
    const functionCalls = response.output.filter((item) => item.type === "function_call");
    if (functionCalls.length === 0) return;

    for (const item of functionCalls) {
      if (item.type !== "function_call") continue;
      calls += 1;
      if (calls > MAX_TOOL_CALLS) throw new Error(`Tool-call cap reached (${MAX_TOOL_CALLS})`);
      const args = parseArgs(item.arguments);
      assertModelToolCall(item.name, args);
      const index = options.nextIndex();
      options.onEvent({
        type: "tool_call",
        index,
        name: item.name,
        args,
        source: "model",
      });
      const callStarted = Date.now();
      const result = await options.client.call(item.name, args);
      const durationMs = Date.now() - callStarted;
      const imageBytes = result.imageBase64 ? Buffer.from(result.imageBase64, "base64").byteLength : null;
      const summary = summarizeToolResult(item.name, result.text, imageBytes);
      const imageDataUrl = result.imageBase64
        ? `data:${result.imageMime ?? "image/png"};base64,${result.imageBase64}`
        : undefined;
      options.onEvent({
        type: "tool_result",
        index,
        name: item.name,
        durationMs,
        summary,
        imageDataUrl,
      });
      input.push({
        type: "function_call_output",
        call_id: item.call_id,
        output: result.text || summary,
      });
      if (imageDataUrl) {
        input.push({
          role: "user",
          content: [
            { type: "input_text", text: `Bleed render_png result for tool call ${index}.` },
            { type: "input_image", image_url: imageDataUrl, detail: "high" },
          ],
        });
      }
    }
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Tool arguments must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function wrapOpenAiError(error: unknown): Error {
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401 || error.status === 403) {
      return new Error("OpenAI rejected this API key (401).");
    }
    if (error.status === 429) {
      return new Error("OpenAI rate limit (429).");
    }
    return new Error(`OpenAI error ${error.status ?? ""}: ${error.message}`.trim());
  }
  return error instanceof Error ? error : new Error(String(error));
}
