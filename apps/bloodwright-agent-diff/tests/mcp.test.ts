import { describe, expect, test } from "bun:test";

import { classifyDiffLine, looksLikeDiff, parseSnapshotRefs } from "../shared/diff.ts";
import { decodeRpcLines, encodeRpc, extractToolText } from "../shared/mcp.ts";

describe("MCP JSON-RPC framing", () => {
  test("encodes newline-delimited JSON and decodes complete lines", () => {
    const encoded = encodeRpc({ jsonrpc: "2.0", id: 1, method: "initialize" });
    expect(encoded.endsWith("\n")).toBe(true);
    const first = decodeRpcLines(encoded + '{"jsonrpc":"2.0","id":2');
    expect(first.messages).toHaveLength(1);
    expect(first.rest).toBe('{"jsonrpc":"2.0","id":2');
    const second = decodeRpcLines(`${first.rest},"result":{}}\n`);
    expect(second.messages).toEqual([{ jsonrpc: "2.0", id: 2, result: {} }]);
    expect(second.rest).toBe("");
  });

  test("extracts text content blocks from a tool result", () => {
    expect(
      extractToolText({
        content: [
          { type: "text", text: "- textbox \"Search\" [ref=e1]" },
          { type: "text", text: "(no changes)" },
        ],
      }),
    ).toEqual({ text: '- textbox "Search" [ref=e1]\n(no changes)', isError: false });
    expect(extractToolText({ content: [{ type: "text", text: "Unknown tool" }], isError: true }).isError).toBe(
      true,
    );
  });
});

describe("diff line classification", () => {
  test("classifies +, -, ..., (no changes), and plain snapshot lines", () => {
    expect(classifyDiffLine('+   - textbox "Search" [ref=e3] [focused] value="mug"')).toBe("add");
    expect(classifyDiffLine('-   - textbox "Search" [ref=e3]')).toBe("remove");
    expect(classifyDiffLine("...")).toBe("sep");
    expect(classifyDiffLine("(no changes)")).toBe("none");
    expect(classifyDiffLine('- heading "Corner shop"')).toBe("remove");
    expect(classifyDiffLine('  - button "Add Ceramic mug" [ref=e4]')).toBe("plain");
    expect(looksLikeDiff("(no changes)")).toBe(true);
    expect(looksLikeDiff('+ - textbox "Search" [ref=e1]')).toBe(true);
    expect(looksLikeDiff('- heading "Corner shop"\n- textbox "Search" [ref=e1]')).toBe(false);
  });

  test("parses refs from snapshot and diff lines", () => {
    const refs = parseSnapshotRefs(
      ['- textbox "Search" [ref=e1]', '+ - button "Add Ceramic mug" [ref=e4]'].join("\n"),
    );
    expect(refs.map((hit) => hit.ref)).toEqual(["e1", "e4"]);
    expect(refs[1]?.name).toBe("Add Ceramic mug");
  });
});
