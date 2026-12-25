import { z } from "zod";

export const runPythonArgsSchema = z.object({
  code: z.string().min(1).max(8_000),
});

export const spawnSubagentArgsSchema = z.object({
  task: z.string().min(1).max(4_000),
  name: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/, "name must be a short identifier"),
});

export const compactContextArgsSchema = z.object({
  summary: z.string().min(1).max(8_000),
});

export type RunPythonArgs = z.infer<typeof runPythonArgsSchema>;
export type SpawnSubagentArgs = z.infer<typeof spawnSubagentArgsSchema>;
export type CompactContextArgs = z.infer<typeof compactContextArgsSchema>;

export const TOOL_NAMES = ["run_python", "spawn_subagent", "compact_context"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export function isToolName(value: string): value is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(value);
}

export type ToolParseResult =
  | { ok: true; name: "run_python"; args: RunPythonArgs }
  | { ok: true; name: "spawn_subagent"; args: SpawnSubagentArgs }
  | { ok: true; name: "compact_context"; args: CompactContextArgs }
  | { ok: false; error: string };

export function parseToolArguments(name: string, raw: unknown): ToolParseResult {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return { ok: false, error: `Tool ${name} arguments are not valid JSON.` };
    }
  }
  if (!isToolName(name)) {
    return { ok: false, error: `Unknown demo harness tool: ${name}` };
  }
  switch (name) {
    case "run_python": {
      const result = runPythonArgsSchema.safeParse(parsed);
      if (!result.success) return { ok: false, error: "run_python needs a non-empty code string." };
      return { ok: true, name, args: result.data };
    }
    case "spawn_subagent": {
      const result = spawnSubagentArgsSchema.safeParse(parsed);
      if (!result.success) return { ok: false, error: "spawn_subagent needs task and a short name." };
      return { ok: true, name, args: result.data };
    }
    case "compact_context": {
      const result = compactContextArgsSchema.safeParse(parsed);
      if (!result.success) return { ok: false, error: "compact_context needs a handoff summary." };
      return { ok: true, name, args: result.data };
    }
    default: {
      const _exhaustive: never = name;
      return _exhaustive;
    }
  }
}

export const HARNESS_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "run_python",
      description:
        "Run Python in this agent's persistent local kernel. Variables survive across calls. Sample files are in the working directory.",
      parameters: {
        type: "object",
        properties: {
          code: { type: "string", description: "Python source to execute in the persistent kernel." },
        },
        required: ["code"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "spawn_subagent",
      description: "Start a sub-agent with its own kernel session for a focused subtask. Depth is limited.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "The subtask for the child agent." },
          name: { type: "string", description: "Short identifier for the child agent." },
        },
        required: ["task", "name"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "compact_context",
      description:
        "Write a handoff summary. The demo harness then replaces the conversation with the system prompt plus that summary.",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string", description: "Handoff summary of findings so far." },
        },
        required: ["summary"],
      },
    },
  },
];
