import { expect, test } from "bun:test";
import { join } from "node:path";

import { currentKey, forgetKey, holdKey } from "../src/lib/key.ts";
import { DECISIONS_URL, FALLBACK_MODEL, PRIMARY_MODEL } from "../src/lib/labels.ts";
import { presetQuestions } from "../src/lib/questions.ts";
import { callDecisions } from "../src/lib/raven.ts";

const SECRET = "sk-or-v1-super-secret-key-value";

test("the key is held in memory and forget clears it", () => {
  holdKey(`  ${SECRET}  `);
  expect(currentKey()).toBe(SECRET);
  forgetKey();
  expect(currentKey()).toBeNull();
  holdKey("   ");
  expect(currentKey()).toBeNull();
});

test("sources never store or log the key", async () => {
  const root = join(import.meta.dir, "..");
  const glob = new Bun.Glob("src/**/*.{ts,tsx}");
  let blob = "";
  for await (const file of glob.scan({ cwd: root })) {
    blob += await Bun.file(join(root, file)).text();
  }
  expect(blob).not.toContain("localStorage");
  expect(blob).not.toContain("sessionStorage");
  expect(blob).not.toContain("document.cookie");
  expect(blob).not.toContain("indexedDB");
  expect(blob).not.toContain("console.");
  expect(blob).not.toContain(SECRET);
});

test("a live call does not put the key in the URL, body, or logs", async () => {
  const logs: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  };
  const storage = {
    setItem() {
      throw new Error("stored");
    },
    getItem() {
      throw new Error("read");
    },
  };
  const previousLocal = globalThis.localStorage;
  const previousSession = globalThis.sessionStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
  try {
    const seen: { url?: string; body?: string; authorization?: string | null } = {};
    const result = await callDecisions({
      apiKey: SECRET,
      state: [{ role: "user", content: "hi" }],
      questions: { stuck_in_loop: presetQuestions().stuck_in_loop! },
      fetchImpl: async (url, init) => {
        seen.url = url;
        seen.body = typeof init?.body === "string" ? init.body : "";
        seen.authorization = new Headers(init?.headers).get("Authorization");
        return new Response(JSON.stringify({ error: { message: `bad key ${SECRET}`, code: 401 } }), { status: 401 });
      },
    });
    expect(seen.url).toBe(DECISIONS_URL);
    expect(seen.url).not.toContain(SECRET);
    expect(seen.body).not.toContain(SECRET);
    expect(seen.authorization).toBe(`Bearer ${SECRET}`);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).not.toContain(SECRET);
      expect(result.offerRecorded).toBe(true);
    }
    expect(logs.join("")).not.toContain(SECRET);
  } finally {
    console.log = original;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previousLocal });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: previousSession });
  }
});

test("unknown-model 404 falls back once, other 404s do not", async () => {
  const calls: string[] = [];
  const fallback = await callDecisions({
    apiKey: SECRET,
    state: [{ role: "user", content: "hi" }],
    questions: { stuck_in_loop: presetQuestions().stuck_in_loop! },
    fetchImpl: async (_url, init) => {
      const model = JSON.parse(String(init?.body)).model as string;
      calls.push(model);
      if (model === PRIMARY_MODEL) {
        return new Response(JSON.stringify({ error: { message: "Unknown model: langchain/raven-1:free", code: 404 } }), {
          status: 404,
        });
      }
      return new Response(
        JSON.stringify({
          model,
          answers: { stuck_in_loop: { type: "noul", noul: 0.5 } },
          usage: { input_tokens: 10, output_tokens: 2, cost: 0 },
        }),
        { status: 200 },
      );
    },
  });
  expect(calls).toEqual([PRIMARY_MODEL, FALLBACK_MODEL]);
  expect(fallback.ok).toBe(true);
  if (fallback.ok) {
    expect(fallback.modelUsed).toBe(FALLBACK_MODEL);
    expect(fallback.fellBack).toBe(true);
    expect(JSON.stringify(fallback)).not.toContain(SECRET);
  }

  const otherCalls: string[] = [];
  const blocked = await callDecisions({
    apiKey: SECRET,
    state: [{ role: "user", content: "hi" }],
    questions: { stuck_in_loop: presetQuestions().stuck_in_loop! },
    fetchImpl: async (_url, init) => {
      otherCalls.push(JSON.parse(String(init?.body)).model as string);
      return new Response(JSON.stringify({ error: { message: "No endpoints found", code: 404 } }), { status: 404 });
    },
  });
  expect(otherCalls).toEqual([PRIMARY_MODEL]);
  expect(blocked.ok).toBe(false);
});

test("a network error offers recorded mode and does not swap in a fixture", async () => {
  const result = await callDecisions({
    apiKey: SECRET,
    state: [{ role: "user", content: "hi" }],
    questions: { stuck_in_loop: presetQuestions().stuck_in_loop! },
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.status).toBe("network");
    expect(result.offerRecorded).toBe(true);
    expect(result.message).not.toContain(SECRET);
    expect(JSON.stringify(result)).not.toContain("recorded fixture");
  }
});
