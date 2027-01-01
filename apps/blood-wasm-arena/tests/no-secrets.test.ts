import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const SKIP = new Set(["node_modules", "dist", ".blood-toolchain", "media"]);

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

test("no key-like strings in the app tree", () => {
  const files = walk(root).filter((p) => !p.endsWith(".wasm") && !p.endsWith(".png") && !p.endsWith(".mp4"));
  const hits: string[] = [];
  const pattern = new RegExp(
    ["OPENAI", "API", "KEY"].join("_") + "|" + ["sk", "[A-Za-z0-9]{20,}"].join("-"),
  );
  for (const file of files) {
    if (file.endsWith("no-secrets.test.ts")) continue;
    const text = readFileSync(file, "utf8");
    if (pattern.test(text)) hits.push(file);
  }
  expect(hits).toEqual([]);
});
