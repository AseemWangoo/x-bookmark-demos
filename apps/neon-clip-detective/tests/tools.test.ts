import { describe, expect, test } from "bun:test";

import { FIXTURES } from "../shared/catalog.ts";
import { continueAfterTools } from "../server/history.ts";
import { INLINE_REQUEST_BUDGET_BYTES, resolveCarrier } from "../server/media.ts";
import { readFixture } from "../server/files.ts";
import { runScriptedCall } from "../server/tools.ts";

describe("function results", () => {
  test("recorded fixture traces carry real media and the documented processing fields", async () => {
    const names = new Set<string>();
    for (const fixture of FIXTURES) {
      const media = await readFixture(fixture);
      expect(media.bytes.byteLength).toBeGreaterThan(100);
      for (const call of fixture.calls) {
        names.add(call.name);
        const trace = await runScriptedCall(fixtureMedia(media), call, { inlineByteLimit: INLINE_REQUEST_BUDGET_BYTES });
        const result = trace.functionResult;
        expect(result.type).toBe("function_result");
        expect(result.name).toBe(call.name);
        expect(result.call_id).toBe(call.callId);
        const text = result.result[0];
        const mediaBlock = result.result[1];
        expect(text?.type).toBe("text");
        expect(mediaBlock && "data" in mediaBlock && mediaBlock.data).toBeTruthy();
        if (mediaBlock && "data" in mediaBlock && mediaBlock.data) {
          expect(Buffer.from(mediaBlock.data, "base64").byteLength).toBe(media.bytes.byteLength);
        }
        if (call.name === "sliceClip" && mediaBlock?.type === "video") {
          expect(mediaBlock.processing).toEqual({
            type: "static",
            start_offset: `${call.args.start}s`,
            end_offset: `${call.args.end}s`,
          });
        }
        if (call.name === "extractAudio" && fixture.kind === "video" && mediaBlock?.type === "video") {
          expect(mediaBlock.processing.content_layers).toEqual(["audio"]);
          expect(mediaBlock.processing.type).toBe("static");
          expect(mediaBlock.processing.start_offset).toBe("4s");
        }
        if (call.name === "extractAudio" && fixture.kind === "audio" && mediaBlock?.type === "audio") {
          expect(mediaBlock.mime_type).toBe("audio/wav");
          expect(mediaBlock.processing).toEqual({
            type: "static",
            start_offset: `${call.args.start}s`,
            end_offset: `${call.args.end}s`,
          });
        }
        if (call.name === "getPage" && mediaBlock?.type === "document") {
          expect(mediaBlock.processing).toEqual({
            type: "static",
            page_options: { start_page: call.args.n, end_page: call.args.n },
          });
          expect(mediaBlock.mime_type).toBe("application/pdf");
        }
      }
    }
    expect(names).toEqual(new Set(["sliceClip", "extractAudio", "getPage"]));
  });

  test("uses a Files API uri once the inline budget is exceeded", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const carrier = await resolveCarrier(bytes, {
      inlineByteLimit: 4,
      upload: async () => "https://generativelanguage.googleapis.com/v1beta/files/fixture",
    });
    expect(carrier).toEqual({ uri: "https://generativelanguage.googleapis.com/v1beta/files/fixture" });
    const inline = await resolveCarrier(Uint8Array.from([104, 105]), { inlineByteLimit: INLINE_REQUEST_BUDGET_BYTES });
    expect(Buffer.from(inline.data ?? "", "base64").toString()).toBe("hi");
  });
});

describe("thought signatures", () => {
  test("keeps thought signatures on the stateless hop and does not resend them when the interaction is stored", () => {
    const thought = { type: "thought", signature: "sig-keep-me" };
    const call = { type: "function_call", id: "call-1", name: "sliceClip", arguments: { start: 4, end: 8.5 } };
    const result = {
      type: "function_result" as const,
      name: "sliceClip",
      call_id: "call-1",
      result: [{ type: "text" as const, text: "Pricing line." }],
    };
    const stateless = continueAfterTools({
      stored: false,
      history: [{ type: "user_input", content: [{ type: "text", text: "when?" }] }],
      modelSteps: [thought, call],
      results: [result],
    });
    expect(JSON.stringify(stateless.input)).toContain("sig-keep-me");
    const stored = continueAfterTools({
      stored: true,
      previousId: "int-1",
      history: [{ type: "user_input" }],
      modelSteps: [thought, call],
      results: [result],
    });
    expect(stored.previous_interaction_id).toBe("int-1");
    expect(stored.input).toEqual([result]);
    expect(JSON.stringify(stored.history)).toContain("sig-keep-me");
  });
});

function fixtureMedia<T>(media: T): T {
  return media;
}
