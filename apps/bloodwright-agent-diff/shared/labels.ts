export const MEASURED_LABEL = "measured on this machine";
export const RECORDED_LABEL = "recorded run";
export const HAND_AUTHORED_LABEL = "hand-authored";
export const CLAIMS_BOX_TITLE = "Publisher claims (not measured here)";
export const MEMORY_LABEL = "peak sampled PSS (Linux), measured on this machine";
export const MEMORY_UNAVAILABLE = "memory unavailable";
export const TOKEN_SCOPE_NOTE =
  "Token counts are tool-output volume (o200k_base), not billable model tokens. Requests, MCP framing, and tool schemas are excluded.";
export const FORMAT_NOTE =
  "Per-step output formats differ: Bloodwright returns diff snapshots with refs; Playwright returns a full ariaSnapshot. Sizes compare each tool's own output.";
export const END_TO_END_NOTE =
  "The comparison is end to end on the same Chromium with each tool's default launch flags. Bloodwright adds low-memory flags and keeps the sandbox on. Blood Browser is not used.";
export const THIMORROW_NOTE =
  "npm `bloodwright` (Thimorrow) is a different project; this demo uses `bloodwright-core` by raihankhan-rk.";
export const CREDIT_LINE = "Bloodwright by Raihan Khan, Apache-2.0.";
export const UNOFFICIAL_LINE = "Unofficial demo, not affiliated with the author.";
export const VENDOR_NOTE =
  "Vendored bloodwright-core@0.1.0-alpha.1 from the official npm tarball (Apache-2.0), depended on as file:./vendor/bloodwright-core.";
export const SCRIPTED_NOTE = "The task is scripted with no model.";
export const MCP_LANE_LABEL = "Bloodwright MCP path";
export const SESSION_LANE_LABEL = "Bloodwright session API (same code as the MCP server)";
export const PLAYWRIGHT_LANE_LABEL = "stock Playwright";
export const FIXTURE_LICENSE = "Generated for this demo, CC0. Hand-authored fixture site.";

export const CLAIM_SPEED_RAM =
  "9.2x faster / 87% less RAM: Bloodwright + Blood Browser vs Playwright + Chrome (author's post).";
export const CLAIM_README_ADAPTER =
  "README: the published npm adapter on the same Chrome is 19–50% slower and uses 47–58% more PSS than stock Playwright (bloodwright-core@0.1.0-alpha.0).";
export const CLAIM_TOKENS =
  "55% fewer tokens than @playwright/mcp: the author's own claim.";

export const PUBLISHER_CLAIMS = [CLAIM_SPEED_RAM, CLAIM_README_ADAPTER, CLAIM_TOKENS] as const;

export const RUN_COMMAND = "cd apps/bloodwright-agent-diff && bun install && bun run dev";
