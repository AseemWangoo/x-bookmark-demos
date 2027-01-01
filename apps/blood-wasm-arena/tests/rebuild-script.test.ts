import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const script = readFileSync(join(import.meta.dir, "../scripts/rebuild-wasm.sh"), "utf8");

test("rebuild script pins Blood v0.0.30 URL and tarball sha256", () => {
  expect(script).toContain('BLOOD_VERSION="0.0.30"');
  expect(script).toContain(
    "https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}/${ASSET}",
  );
  expect(script).toContain(
    'SHA256="634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab"',
  );
  expect(script).toContain(
    'EXPECTED_WASM_SHA256="9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811"',
  );
});
