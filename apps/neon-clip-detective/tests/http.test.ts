import { describe, expect, test } from "bun:test";

import { FIXTURES } from "../shared/catalog.ts";
import { createApp } from "../server/http.ts";
import { readFixture } from "../server/files.ts";
import { MODEL_ID } from "../shared/types.ts";
import type { GenaiLike, InteractionResponse } from "../server/gemini.ts";
import type { TraceEvent } from "../shared/types.ts";

const secret = "super-secret-gemini-key-xyz";

describe("http", () => {
  test("mode never returns the key and recorded is the default", async () => {
    const app = createApp({ env: { GEMINI_API_KEY: secret, DEMO: "1", THINKING_LEVEL: "xhigh" } });
    const response = await app.handle(new Request("http://clip.local/api/mode"));
    const text = await response.text();
    expect(text).not.toContain(secret);
    expect(text).not.toContain("GEMINI_API_KEY");
    const payload = JSON.parse(text) as { defaultMode: string; liveAvailable: boolean; thinkingLevel: string; model: string; freeTier: boolean };
    expect(payload.defaultMode).toBe("recorded");
    expect(payload.liveAvailable).toBe(true);
    expect(payload.thinkingLevel).toBe("high");
    expect(payload.model).toBe(MODEL_ID);
    expect(payload.freeTier).toBe(false);
    expect(text).toContain("Recorded demo mode");
    expect(text).toContain("Neon is not on the Gemini API Free tier");
    expect(text).toContain("not Antigravity / not OAuth");
  });

  test("recorded ask works with no key and replays slice, audio, and page traces", async () => {
    const app = createApp({ env: {} });
    for (const fixture of FIXTURES) {
      const response = await app.handle(
        new Request("http://clip.local/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ fixtureId: fixture.id, question: fixture.question, mode: "recorded" }),
        }),
      );
      expect(response.status).toBe(200);
      const view = (await response.json()) as {
        mode: string;
        banner: string;
        answer: string;
        citations: Array<{ kind: string }>;
        trace: TraceEvent[];
      };
      expect(view.mode).toBe("recorded");
      expect(view.banner).toBe("Recorded demo mode");
      expect(view.answer).toBe(fixture.answer);
      expect(view.citations.length).toBeGreaterThan(0);
      expect(view.trace.map((event) => event.name)).toEqual(fixture.calls.map((call) => call.name));
      expect(JSON.stringify(view)).not.toContain("generativelanguage.googleapis.com");
    }
  });

  test("live mode without a key falls back to recorded and does not call Google", async () => {
    let called = false;
    const client: GenaiLike = {
      interactions: {
        create: () => {
          called = true;
          return Promise.resolve({ id: "nope" });
        },
      },
      files: {
        upload: () => Promise.resolve({}),
        get: () => Promise.resolve({}),
      },
    };
    const app = createApp({ env: {}, client });
    const fixture = FIXTURES[0]!;
    const response = await app.handle(
      new Request("http://clip.local/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fixtureId: fixture.id, question: fixture.question, mode: "live" }),
      }),
    );
    const view = (await response.json()) as { mode: string; fallback: string; banner: string };
    expect(called).toBe(false);
    expect(view.mode).toBe("recorded");
    expect(view.banner).toBe("Recorded demo mode");
    expect(view.fallback).toContain("paid GEMINI_API_KEY");
  });
});

describe("live loop", () => {
  test("sends multimodal function results on the Interactions API and keeps thinking at high", async () => {
    const calls: unknown[] = [];
    const client: GenaiLike = {
      interactions: {
        create: (params) => {
          calls.push(params);
          const response: InteractionResponse =
            calls.length === 1
              ? {
                  id: "int-1",
                  steps: [
                    { type: "thought", signature: "sig-keep-me" },
                    { type: "function_call", id: "call-1", name: "sliceClip", arguments: { start: 4, end: 8.5 } },
                  ],
                }
              : { id: "int-2", output_text: "The speaker mentions pricing at 0:04.", steps: [] };
          return Promise.resolve(response);
        },
      },
      files: {
        upload: () => Promise.resolve({ uri: "https://generativelanguage.googleapis.com/v1beta/files/should-not-upload" }),
        get: () => Promise.resolve({}),
      },
    };
    const app = createApp({ env: { GEMINI_API_KEY: secret, THINKING_LEVEL: "high" }, client });
    const fixture = FIXTURES[0]!;
    const media = await readFixture(fixture);
    const response = await app.handle(
      new Request("http://clip.local/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fixtureId: fixture.id, question: fixture.question, mode: "live" }),
      }),
    );
    expect(response.status).toBe(200);
    const view = (await response.json()) as { mode: string; answer: string; citations: Array<{ label: string }>; trace: TraceEvent[] };
    expect(view.mode).toBe("live");
    expect(view.answer).toContain("0:04");
    expect(view.citations[0]?.label).toBe("0:04");
    expect(view.trace).toHaveLength(1);
    const block = view.trace[0]?.functionResult.result[1];
    expect(block?.type).toBe("video");
    if (block?.type === "video") {
      expect(block.processing).toEqual({ type: "static", start_offset: "4s", end_offset: "8.5s" });
      expect(Buffer.from(block.data ?? "", "base64").byteLength).toBe(media.bytes.byteLength);
      expect(block.uri).toBeUndefined();
    }
    const first = calls[0] as { model: string; generation_config: { thinking_level: string }; tools: Array<{ name: string }> };
    const second = calls[1] as { previous_interaction_id: string; input: Array<{ type: string; result: unknown }>; generation_config: { thinking_level: string } };
    expect(first.model).toBe("gemini-4-neon");
    expect(first.generation_config.thinking_level).toBe("high");
    expect(first.tools.map((tool) => tool.name)).toEqual(["sliceClip", "extractAudio", "getPage"]);
    expect(second.previous_interaction_id).toBe("int-1");
    expect(second.generation_config.thinking_level).toBe("high");
    expect(second.input[0]?.type).toBe("function_result");
    expect(JSON.stringify(calls)).not.toContain(secret);
    expect(JSON.stringify(view)).not.toContain(secret);
  });
});
