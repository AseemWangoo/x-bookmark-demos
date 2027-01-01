import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("bunfig keeps minimumReleaseAge = 259200", () => {
  const text = readFileSync(join(import.meta.dir, "../bunfig.toml"), "utf8");
  expect(text).toContain("minimumReleaseAge = 259200");
});
