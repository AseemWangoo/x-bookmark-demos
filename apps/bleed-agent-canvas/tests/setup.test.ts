import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BLEED_DOWNLOAD_URL, BLEED_SHA256, BLEED_VERSION } from "../shared/bleed.ts";
import { assertSha256, sha256Hex } from "../scripts/setup-bleed.ts";

const root = join(import.meta.dir, "..");

test("pins the Bleed release tag, URL, and sha256", () => {
  expect(BLEED_VERSION).toBe("v0.1.0-alpha.6");
  expect(BLEED_DOWNLOAD_URL).toBe(
    "https://github.com/R44VC0RP/bleed/releases/download/v0.1.0-alpha.6/Bleed-linux-x86_64.tar.gz",
  );
  expect(BLEED_SHA256).toBe("db16e6a20adb6e272614722b7e101716f45dc2e43bd1995705f8968ff261b3ac");
});

test("checksum check rejects a wrong digest", () => {
  const bytes = new TextEncoder().encode("not-the-bleed-tarball");
  expect(sha256Hex(bytes)).not.toBe(BLEED_SHA256);
  expect(() => assertSha256(bytes, BLEED_SHA256)).toThrow(/sha256 mismatch/);
});

test("bunfig keeps the 72-hour install gate", () => {
  const bunfig = readFileSync(join(root, "bunfig.toml"), "utf8");
  expect(bunfig).toContain("minimumReleaseAge = 259200");
});
