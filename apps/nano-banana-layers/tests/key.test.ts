import { join } from "node:path";

import { expect, test } from "bun:test";

const root = join(import.meta.dir, "..");

test("client sources do not reference the server key", async () => {
  const glob = new Bun.Glob("src/**/*.{ts,tsx,css,html}");
  let blob = await Bun.file(join(root, "index.html")).text();
  for await (const file of glob.scan({ cwd: root })) {
    blob += await Bun.file(join(root, file)).text();
  }
  expect(blob).not.toContain("GEMINI_API_KEY");
  expect(blob).not.toContain("apiKey");
  expect(blob).not.toContain("@google/genai");
});
