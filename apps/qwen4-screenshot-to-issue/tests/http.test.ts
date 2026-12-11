import { describe, expect, test } from "bun:test";

import { createApp } from "../server/http.ts";
import type { ServerEvent, StatusPayload } from "../shared/types.ts";

const checkout = {
  mode: "recorded" as const,
  provider: "ollama" as const,
  fixtureId: "checkout-overlap",
  source: "image" as const,
  images: [],
};

async function readEvents(response: Response): Promise<ServerEvent[]> {
  const text = await response.text();
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as ServerEvent);
}

describe("draft API", () => {
  test("recorded mode streams the fixture draft and a meter labeled recorded", async () => {
    const app = createApp({ env: {}, recordedDelayMs: 0 });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify(checkout),
      }),
    );
    expect(response.status).toBe(200);
    const events = await readEvents(response);
    const draft = events.find((event) => event.type === "draft");
    const meter = events.find((event) => event.type === "meter");
    expect(draft?.type === "draft" && draft.draft.title).toContain("$48.00");
    expect(meter?.type === "meter" && meter.meter.source).toBe("recorded");
    expect(meter?.type === "meter" && meter.meter.counter.toLowerCase()).toContain("recorded");
    expect(meter?.type === "meter" && meter.meter.ttftMs).toBe(480);
    expect(events.some((event) => event.type === "done")).toBe(true);
    expect(JSON.stringify(events)).not.toContain("api.github.com");
  });

  test("recorded mode refuses a custom image with no fixture", async () => {
    const app = createApp({ env: {}, recordedDelayMs: 0 });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify({ ...checkout, fixtureId: null, images: [{ mediaType: "image/png", dataBase64: "aaaa" }] }),
      }),
    );
    expect(response.status).toBe(422);
  });

  test("live Ollama falls back to the recorded fixture when the host does not answer", async () => {
    const app = createApp({
      env: { OLLAMA_HOST: "http://127.0.0.1:9" },
      recordedDelayMs: 0,
      fetchImpl: (() => Promise.reject(new Error("connect ECONNREFUSED"))),
    });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify({
          ...checkout,
          mode: "live",
          images: [{ mediaType: "image/png", dataBase64: "aaaa" }],
        }),
      }),
    );
    const events = await readEvents(response);
    const notice = events.find((event) => event.type === "notice");
    const meter = events.find((event) => event.type === "meter");
    expect(notice?.type === "notice" && notice.message).toContain("recorded");
    expect(meter?.type === "meter" && meter.meter.source).toBe("recorded");
  });

  test("live OpenRouter without a key falls back and does not call the network", async () => {
    let called = 0;
    const app = createApp({
      env: {},
      recordedDelayMs: 0,
      fetchImpl: (() => {
        called += 1;
        return Promise.reject(new Error("should not be called"));
      }),
    });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify({
          ...checkout,
          mode: "live",
          provider: "openrouter",
          images: [{ mediaType: "image/png", dataBase64: "aaaa" }],
        }),
      }),
    );
    const events = await readEvents(response);
    expect(called).toBe(0);
    expect(events.some((event) => event.type === "notice" && event.message.includes("OPENROUTER_API_KEY"))).toBe(true);
    expect(events.some((event) => event.type === "meter" && event.meter.source === "recorded")).toBe(true);
  });

  test("status stays on recorded by default and does not leak a key", async () => {
    const app = createApp({
      env: { OPENROUTER_API_KEY: "sk-test-secret" },
      fetchImpl: (() => Promise.resolve(new Response("nope", { status: 500 }))),
    });
    const response = await app.handle(new Request("http://127.0.0.1/api/status"));
    const body = (await response.json()) as StatusPayload;
    expect(body.defaultMode).toBe("recorded");
    expect(body.reasoning).toBe("low");
    expect(body.openrouter.configured).toBe(true);
    expect(body.openrouter.model).toBe("qwen/qwen4-35b-a3b");
    expect(body.ollama.model).toBe("qwen4:35b-a3b");
    expect(JSON.stringify(body)).not.toContain("sk-test-secret");
    expect(body.fixtures.map((fixture) => fixture.id)).toEqual(["checkout-overlap", "toast-clip"]);
  });
});

describe("live meter from reported usage", () => {
  test("Ollama eval_count becomes tok/s and reasoning low is sent", async () => {
    let body = "";
    const now = clockOf([10_000, 10_500, 11_500]);
    const app = createApp({
      env: { OLLAMA_HOST: "http://127.0.0.1:11434" },
      recordedDelayMs: 0,
      now,
      fetchImpl: (async (_url, init) => {
        body = String(init?.body ?? "");
        const lines = [
          JSON.stringify({ message: { content: '{"title":"Pay button covers the total","steps":["Open checkout"],"expected":"Total visible","actual":"Pay $0.00","labels":["bug"]}' }, done: false }),
          JSON.stringify({ message: { content: "" }, done: true, eval_count: 40 }),
        ];
        return new Response(`${lines.join("\n")}\n`, { status: 200 });
      }),
    });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify({
          ...checkout,
          mode: "live",
          images: [{ mediaType: "image/png", dataBase64: "aaaa" }],
        }),
      }),
    );
    const events = await readEvents(response);
    const meter = events.find((event) => event.type === "meter");
    expect(body).toContain('"think":"low"');
    expect(body).toContain('"model":"qwen4:35b-a3b"');
    expect(meter?.type === "meter" && meter.meter.source).toBe("usage");
    expect(meter?.type === "meter" && meter.meter.counter).toBe("eval_count");
    expect(meter?.type === "meter" && meter.meter.ttftMs).toBe(500);
    expect(meter?.type === "meter" && meter.meter.reasoning).toBe("low");
    const draft = events.find((event) => event.type === "draft");
    expect(draft?.type === "draft" && draft.parsed).toBe(true);
  });

  test("a rejected Ollama think level retries with reasoning off", async () => {
    const thinks: unknown[] = [];
    const app = createApp({
      env: {},
      recordedDelayMs: 0,
      now: clockOf([0, 0, 100, 500]),
      fetchImpl: (async (_url, init) => {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as { think?: unknown };
        thinks.push(parsed.think);
        if (parsed.think === "low") {
          return new Response("unknown think level", { status: 400 });
        }
        const payload = JSON.stringify({
          message: { content: '{"title":"T","steps":["S"],"expected":"E","actual":"A","labels":["bug"]}' },
          done: true,
          eval_count: 8,
        });
        return new Response(`${payload}\n`, { status: 200 });
      }),
    });
    const response = await app.handle(
      new Request("http://127.0.0.1/api/draft", {
        method: "POST",
        body: JSON.stringify({
          ...checkout,
          mode: "live",
          images: [{ mediaType: "image/png", dataBase64: "aaaa" }],
        }),
      }),
    );
    const events = await readEvents(response);
    const meter = events.find((event) => event.type === "meter");
    expect(thinks).toEqual(["low", false]);
    expect(meter?.type === "meter" && meter.meter.reasoning).toBe("off");
    expect(meter?.type === "meter" && meter.meter.source).toBe("usage");
  });
});

function clockOf(stamps: number[]): () => number {
  let index = 0;
  return () => {
    const value = stamps[Math.min(index, stamps.length - 1)] ?? 0;
    index += 1;
    return value;
  };
}
