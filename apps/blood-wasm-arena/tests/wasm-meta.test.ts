import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { WASM_BYTES, WASM_SHA256 } from "../src/lib/labels.ts";
import { wasmImportCount } from "../src/wasm/imports.ts";

const root = join(import.meta.dir, "..");

test("committed htmlx.wasm matches pinned size and sha256", () => {
  const bytes = readFileSync(join(root, "public/htmlx.wasm"));
  expect(bytes.byteLength).toBe(WASM_BYTES);
  const sha = createHash("sha256").update(bytes).digest("hex");
  expect(sha).toBe(WASM_SHA256);
});

test("htmlx.wasm is a wasm module with zero imports", () => {
  const bytes = new Uint8Array(readFileSync(join(root, "public/htmlx.wasm")));
  expect(wasmImportCount(bytes)).toBe(0);
});
