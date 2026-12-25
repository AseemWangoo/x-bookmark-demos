import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { currentKey, forgetKey, holdKey } from "../src/lib/key.ts";
import { OPENROUTER_URL } from "../shared/labels.ts";
import { callOpenRouter } from "../shared/openrouter.ts";

const SECRET = "sk-or-v1-super-secret-key-value";
const root = join(import.meta.dir, "..");

test("the key is held in memory and Forget key clears it", () => {
  holdKey(`  ${SECRET}  `);
  expect(currentKey()).toBe(SECRET);
  forgetKey();
  expect(currentKey()).toBeNull();
});

test("the key never reaches storage, logs, URLs, or fixtures", async () => {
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

  const sources = collectText(["src", "shared", "server", "fixtures", "samples"]);
  expect(sources).not.toContain("localStorage");
  expect(sources).not.toContain("sessionStorage");
  expect(sources).not.toContain("document.cookie");
  expect(sources).not.toContain("indexedDB");
  expect(sources).not.toContain(SECRET);
  expect(sources).not.toContain("sk-or-v1-");

  try {
    const seen: { url?: string; body?: string } = {};
    const result = await callOpenRouter({
      apiKey: SECRET,
      effort: "max",
      messages: [{ role: "user", content: "hi" }],
      fetchImpl: async (url, init) => {
        seen.url = url;
        seen.body = typeof init?.body === "string" ? init.body : "";
        return new Response(JSON.stringify({ error: { message: `bad ${SECRET}`, code: 401 } }), { status: 401 });
      },
    });
    expect(seen.url).toBe(OPENROUTER_URL);
    expect(seen.url).not.toContain(SECRET);
    expect(seen.body).not.toContain(SECRET);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).not.toContain(SECRET);
    expect(logs.join("")).not.toContain(SECRET);
  } finally {
    console.log = original;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previousLocal });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: previousSession });
  }
});

function collectText(dirs: string[]): string {
  let blob = "";
  for (const dir of dirs) {
    blob += walk(join(root, dir));
  }
  return blob;
}

function walk(dir: string): string {
  let blob = "";
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) blob += walk(path);
    else if (/\.(ts|tsx|json|md|txt|py|csv)$/.test(entry.name)) blob += readFileSync(path, "utf8");
  }
  return blob;
}
