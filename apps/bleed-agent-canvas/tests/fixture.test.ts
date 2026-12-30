import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { extractBleedArchive, isStandaloneHtmlDocument } from "../shared/extract.ts";
import type { FixtureSession } from "../shared/types.ts";

const root = join(import.meta.dir, "..");
const fixtureDir = join(root, "fixtures");

test("fixture files exist and standalone HTML is a complete document", () => {
  const session = JSON.parse(readFileSync(join(fixtureDir, "session.json"), "utf8")) as FixtureSession;
  expect(session.calls.length).toBeGreaterThanOrEqual(9);
  const html = readFileSync(join(fixtureDir, session.outputs.standaloneHtmlFile), "utf8");
  expect(isStandaloneHtmlDocument(html)).toBe(true);
  expect(html.toLowerCase().startsWith("<!doctype html")).toBe(true);
  const png = readFileSync(join(fixtureDir, session.outputs.renderFile));
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const bleed = readFileSync(join(fixtureDir, session.outputs.bleedFile));
  expect(bleed.byteLength).toBeGreaterThan(100);
});

test("fixture has no key-like strings", () => {
  const files = readdirSync(fixtureDir);
  const keyLike = /(sk-[A-Za-z0-9]{10,}|OPENAI_API_KEY\s*=\s*\S+|Bearer\s+[A-Za-z0-9\-_]{20,})/;
  for (const name of files) {
    if (name.endsWith(".png") || name.endsWith(".bleed")) continue;
    const text = readFileSync(join(fixtureDir, name), "utf8");
    expect(text).not.toMatch(keyLike);
  }
});

test("export_bleed helper reads bleed_base64", () => {
  const archive = extractBleedArchive(
    JSON.stringify({ filename: "design.bleed", bleed_base64: Buffer.from("PK").toString("base64") }),
  );
  expect(archive.filename).toBe("design.bleed");
  expect(Buffer.from(archive.bytes).toString()).toBe("PK");
});
