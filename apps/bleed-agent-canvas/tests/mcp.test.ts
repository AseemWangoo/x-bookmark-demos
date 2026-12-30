import { describe, expect, test } from "bun:test";

import { decodeRpcLines, encodeRpc, extractToolResult, matchRpcId } from "../shared/mcp.ts";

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

  test("matches responses by id and extracts image plus text", () => {
    expect(matchRpcId({ jsonrpc: "2.0", id: 7, result: {} })).toBe(7);
    const extracted = extractToolResult({
      content: [
        { type: "text", text: '{"renderer":"webgl2"}' },
        { type: "image", data: "abc", mimeType: "image/png" },
      ],
    });
    expect(extracted.text).toContain("webgl2");
    expect(extracted.imageBase64).toBe("abc");
    expect(extracted.imageMime).toBe("image/png");
  });
});
