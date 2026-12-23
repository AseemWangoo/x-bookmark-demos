import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const banned = [
  "shiki",
  "prismjs",
  "highlight.js",
  "highlightjs",
  "sugar-high",
  "sugarhigh",
  "refractor",
  "lowlight",
  "starry-night",
];

test("package.json has no highlighting library", () => {
  const pkg = readFileSync(join(root, "package.json"), "utf8").toLowerCase();
  for (const name of banned) {
    expect(pkg.includes(name)).toBe(false);
  }
});

test("source has no highlighting library or span-coloring tokenizer", () => {
  const files = collect(join(root, "src")).concat(collect(join(root, "shared")));
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const text = readFileSync(file, "utf8").toLowerCase();
    for (const name of banned) {
      expect(text.includes(name)).toBe(false);
    }
    expect(text.includes("dangerouslysetinnerhtml")).toBe(false);
  }
  const app = readFileSync(join(root, "src", "App.tsx"), "utf8");
  expect(app).toContain("<textarea");
  expect(app).toContain("fontKerning");
  expect(app).not.toMatch(/\btokenize\s*\(/);
  expect(app).not.toContain("createElement(\"span\")");
});

function collect(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      out.push(...collect(path));
      continue;
    }
    if (/\.(ts|tsx|js|css)$/.test(entry)) out.push(path);
  }
  return out;
}
