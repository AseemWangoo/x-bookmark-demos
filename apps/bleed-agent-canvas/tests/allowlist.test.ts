import { expect, test } from "bun:test";

import {
  EXEC_READ_COMMANDS,
  MODEL_TOOL_ALLOWLIST,
  assertModelToolCall,
  isExecReadCommand,
  isModelTool,
} from "../shared/bleed.ts";

test("model allowlist is the planned Bleed tool set", () => {
  expect([...MODEL_TOOL_ALLOWLIST]).toEqual([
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
  ]);
  expect(isModelTool("project_share")).toBe(false);
  expect(isModelTool("render_png")).toBe(true);
});

test("exec is limited to read commands", () => {
  expect([...EXEC_READ_COMMANDS]).toEqual(["export.html", "tree.outline", "agent.commands"]);
  expect(isExecReadCommand("export.html")).toBe(true);
  expect(isExecReadCommand("node.delete")).toBe(false);
  expect(() => assertModelToolCall("exec", { cmd: "node.delete" })).toThrow(/read commands/);
  expect(() => assertModelToolCall("project_connect", {})).toThrow(/allowlist/);
  assertModelToolCall("exec", { cmd: "tree.outline" });
});
