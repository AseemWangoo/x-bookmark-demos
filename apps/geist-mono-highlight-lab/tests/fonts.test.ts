import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { FONT_HASHES } from "../shared/fonts.ts";

const fontsDir = join(import.meta.dir, "..", "public", "fonts");

test("vendored fonts match the recorded sha256", () => {
  for (const [file, expected] of Object.entries(FONT_HASHES)) {
    const bytes = readFileSync(join(fontsDir, file));
    const actual = createHash("sha256").update(bytes).digest("hex");
    expect(actual).toBe(expected);
  }
});

test("both license files are present with their license text", () => {
  const ofl = readFileSync(join(fontsDir, "OFL.txt"), "utf8");
  const mit = readFileSync(join(fontsDir, "LICENSE-gpu-lexer.txt"), "utf8");
  expect(ofl).toContain("SIL OPEN FONT LICENSE Version 1.1");
  expect(mit).toContain("MIT License");
  expect(mit).toContain("Copyright (c) 2026 Shu Ding");
});

test("LICENSES.md maps each vendored file to a license, source URL, and sha256", () => {
  const licenses = readFileSync(join(fontsDir, "LICENSES.md"), "utf8");
  for (const [file, hash] of Object.entries(FONT_HASHES)) {
    expect(licenses).toContain(file);
    expect(licenses).toContain(hash);
  }
  expect(licenses).toContain("https://geist-mono-highlight.vercel.app/GeistMonoHighlight.woff2");
  expect(licenses).toContain("OFL.txt");
  expect(licenses).toContain("LICENSE-gpu-lexer.txt");
});
