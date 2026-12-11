import { expect, test } from "bun:test";

import { createApp } from "../server/http.ts";
import type { ServerEvent } from "../shared/types.ts";

test("OpenRouter usage sets tok/s and requests reasoning low", async () => {
  const bodies: string[] = [];
  const app = createApp({
    env: { OPENROUTER_API_KEY: "sk-test" },
    recordedDelayMs: 0,
    now: clockOf([2_000, 2_000, 2_250, 3_250]),
    fetchImpl: (async (input, init) => {
      const url = String(input);
      bodies.push(String(init?.body ?? ""));
      if (url.endsWith("/api/tags")) return new Response("{}", { status: 200 });
      const parsed = JSON.parse(String(init?.body ?? "{}")) as { reasoning_effort?: string };
      if (parsed.reasoning_effort === "low") {
        return new Response(JSON.stringify({ error: { message: "reasoning effort low is not supported" } }), {
          status: 400,
          headers: { "content-type": "application/json" },
        });
      }
      const content = JSON.stringify({
        title: "Toast covered",
        steps: ["Press Save"],
        expected: "Toast stays visible",
        actual: "Header covers it",
        labels: ["bug"],
      });
      const body = [
        sse({ choices: [{ index: 0, delta: { content }, finish_reason: null }] }),
        sse({
          choices: [],
          usage: { prompt_tokens: 11, completion_tokens: 22, total_tokens: 33 },
        }),
        "data: [DONE]\n\n",
      ].join("");
      return new Response(body, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    }),
  });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/draft", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        provider: "openrouter",
        fixtureId: "toast-clip",
        source: "clip",
        images: [
          { mediaType: "image/jpeg", dataBase64: "aaaa" },
          { mediaType: "image/jpeg", dataBase64: "bbbb" },
        ],
      }),
    }),
  );
  const events = (await response.text())
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as ServerEvent);
  const efforts = bodies
    .filter((body) => body.includes("reasoning_effort"))
    .map((body) => (JSON.parse(body) as { reasoning_effort?: string }).reasoning_effort);
  expect(efforts).toEqual(["low", "none"]);
  const meter = events.find((event) => event.type === "meter");
  expect(meter?.type === "meter" && meter.meter.source).toBe("usage");
  expect(meter?.type === "meter" && meter.meter.counter).toBe("completion_tokens");
  expect(meter?.type === "meter" && meter.meter.reasoning).toBe("off");
  expect(meter?.type === "meter" && meter.meter.model).toBe("qwen/qwen4-35b-a3b");
  expect(meter?.type === "meter" && meter.meter.tokensPerSec).toBe(22);
  const draft = events.find((event) => event.type === "draft");
  expect(draft?.type === "draft" && draft.draft.title).toBe("Toast covered");
});

function clockOf(stamps: number[]): () => number {
  let index = 0;
  return () => {
    const value = stamps[Math.min(index, stamps.length - 1)] ?? 0;
    index += 1;
    return value;
  };
}

function sse(payload: Record<string, unknown>): string {
  return `data: ${JSON.stringify({
    id: "chatcmpl-test",
    object: "chat.completion.chunk",
    created: 0,
    model: "qwen/qwen4-35b-a3b",
    ...payload,
  })}\n\n`;
}
