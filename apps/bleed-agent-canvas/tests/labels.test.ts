import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  CLAIM_DESIGN_RULES,
  CLAIM_EDITOR_SIZE,
  CLAIMS_BOX_TITLE,
  CREDIT_LINE,
  PINNED_VERSION_LINE,
  UNOFFICIAL_LINE,
  fixtureBadge,
  labelLooksLive,
  liveBadge,
} from "../shared/labels.ts";
import type { FixtureSession } from "../shared/types.ts";

const root = join(import.meta.dir, "..");

test("fixture kind maps to the honest label and never says live", () => {
  const recorded = fixtureBadge("recorded-agent", "30 Dec 2026, 10:39 am IST", "gpt-6.2-sol");
  const scripted = fixtureBadge("scripted", "30 Dec 2026, 10:39 am IST");
  const hand = fixtureBadge("hand-authored", "30 Dec 2026, 10:39 am IST");
  expect(recorded).toBe("Recorded agent session · gpt-6.2-sol · recorded 30 Dec 2026, 10:39 am IST");
  expect(scripted).toBe("Scripted MCP session (no model) · recorded 30 Dec 2026, 10:39 am IST");
  expect(hand).toBe("Hand-authored");
  expect(labelLooksLive(recorded)).toBe(false);
  expect(labelLooksLive(scripted)).toBe(false);
  expect(labelLooksLive(hand)).toBe(false);
  expect(liveBadge("gpt-6.2-sol")).toBe("Live · OpenAI gpt-6.2-sol · local bleed mcp");
});

test("committed fixture is scripted and honesty labels appear in UI and README", () => {
  const session = JSON.parse(readFileSync(join(root, "fixtures/session.json"), "utf8")) as FixtureSession;
  expect(session.kind).toBe("scripted");
  expect(session.model).toBeNull();
  const label = fixtureBadge(session.kind, session.recordedAtIst);
  expect(label.startsWith("Scripted MCP session (no model)")).toBe(true);
  expect(labelLooksLive(label)).toBe(false);

  const ui = readFileSync(join(root, "src/App.tsx"), "utf8");
  expect(ui).toContain("CLAIMS_BOX_TITLE");
  expect(ui).toContain("CREDIT_LINE");
  expect(ui).toContain("UNOFFICIAL_LINE");
  expect(ui).toContain('sandbox=""');

  const readme = readFileSync(join(root, "README.md"), "utf8");
  for (const text of [
    CLAIMS_BOX_TITLE,
    CLAIM_EDITOR_SIZE,
    CLAIM_DESIGN_RULES,
    CREDIT_LINE,
    UNOFFICIAL_LINE,
    PINNED_VERSION_LINE,
    "Scripted MCP session (no model)",
    "Live · OpenAI",
    "local bleed mcp",
  ]) {
    expect(readme).toContain(text);
  }
});
