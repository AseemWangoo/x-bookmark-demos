export const CREDIT_LINE = "Bleed by Ryan Vogel, MIT.";
export const UNOFFICIAL_LINE = "Unofficial demo, not affiliated with the author.";
export const PINNED_VERSION_LINE = "Pinned Bleed version v0.1.0-alpha.6.";
export const LOCAL_MCP_LINE = "local bleed mcp";
export const CLAIMS_BOX_TITLE = "Publisher claims (not measured here)";
export const CLAIM_EDITOR_SIZE = "3.4 MiB for the whole editor, compressed with Brotli";
export const CLAIM_DESIGN_RULES = "157 design rules";
export const COUNTED_TOOLS_LINE =
  "83 document tools + 7 project tools and 319 RPC commands were counted during planning.";
export const RUN_COMMAND = "cd apps/bleed-agent-canvas && bun install && bun run dev";
export const LIVE_PREFIX = "Live";
export const REPLAY_WORD = "replay";

export type FixtureKind = "recorded-agent" | "scripted" | "hand-authored";

export function liveBadge(model: string): string {
  return `${LIVE_PREFIX} · OpenAI ${model} · ${LOCAL_MCP_LINE}`;
}

export function fixtureBadge(kind: FixtureKind, recordedAtIst: string, model?: string): string {
  switch (kind) {
    case "recorded-agent":
      return `Recorded agent session · ${model ?? "unknown model"} · recorded ${recordedAtIst}`;
    case "scripted":
      return `Scripted MCP session (no model) · recorded ${recordedAtIst}`;
    case "hand-authored":
      return "Hand-authored";
    default: {
      const exhaustive: never = kind;
      throw new Error(`Unhandled fixture kind: ${String(exhaustive)}`);
    }
  }
}

export function rendererLabel(renderer: string | null | undefined): string {
  if (!renderer) return "renderer unknown";
  if (renderer === "webgl2") return "webgl2 via headless Chrome";
  if (renderer === "cpu") return "cpu";
  return renderer;
}

export function labelLooksLive(label: string): boolean {
  return /\blive\b/i.test(label) && !/replay/i.test(label);
}
