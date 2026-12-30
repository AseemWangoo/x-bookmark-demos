export const BLEED_VERSION = "v0.1.0-alpha.6";
export const BLEED_ASSET = "Bleed-linux-x86_64.tar.gz";
export const BLEED_DOWNLOAD_URL =
  "https://github.com/R44VC0RP/bleed/releases/download/v0.1.0-alpha.6/Bleed-linux-x86_64.tar.gz";
export const BLEED_SHA256 = "db16e6a20adb6e272614722b7e101716f45dc2e43bd1995705f8968ff261b3ac";

export const MODEL_TOOL_ALLOWLIST = [
  "project_create",
  "doc_info",
  "tree_get",
  "node_create_tree",
  "node_update",
  "text_set",
  "layout_set",
  "style_set_fill",
  "batch_run",
  "lint_check",
  "render_png",
  "export_code",
  "exec",
] as const;

export type ModelToolName = (typeof MODEL_TOOL_ALLOWLIST)[number];

export const EXEC_READ_COMMANDS = ["export.html", "tree.outline", "agent.commands"] as const;

export const SERVER_OUTPUT_CALLS = [
  { name: "render_png", args: {} },
  { name: "export_code", args: { lang: "html" } },
  { name: "export_code", args: { lang: "react" } },
  { name: "exec", args: { cmd: "export.html", params: { standalone: true } } },
  { name: "export_bleed", args: {} },
] as const;

export const MAX_TOOL_CALLS = 25;
export const MAX_RUN_MS = 180_000;
export const DEFAULT_MODEL = "gpt-6.2-sol";
export const API_PORT = 8787;
export const EXAMPLE_BRIEF = "pricing page for a coffee subscription";

export function isModelTool(name: string): name is ModelToolName {
  return (MODEL_TOOL_ALLOWLIST as readonly string[]).includes(name);
}

export function isExecReadCommand(cmd: string): boolean {
  return (EXEC_READ_COMMANDS as readonly string[]).includes(cmd);
}

export function assertModelToolCall(name: string, args: Record<string, unknown>): void {
  if (!isModelTool(name)) {
    throw new Error(`Tool ${name} is not on the model allowlist`);
  }
  if (name === "exec") {
    const cmd = typeof args.cmd === "string" ? args.cmd : "";
    if (!isExecReadCommand(cmd)) {
      throw new Error(`exec is limited to read commands: ${EXEC_READ_COMMANDS.join(", ")}`);
    }
  }
}
