import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const SECRET = "super-secret-gemini-key-value";

test("client sources do not reference the server key or the SDK", async () => {
  const glob = new Bun.Glob("src/**/*.{ts,tsx,css,html}");
  let blob = await Bun.file(join(root, "index.html")).text();
  for await (const file of glob.scan({ cwd: root })) {
    blob += await Bun.file(join(root, file)).text();
  }
  expect(blob).not.toContain("GEMINI_API_KEY");
  expect(blob).not.toContain("apiKey");
  expect(blob).not.toContain("@google/genai");
  expect(blob).not.toContain(SECRET);
});

test("the client bundle does not contain the key or the SDK", async () => {
  const dist = join(root, "dist");
  if (!existsSync(dist)) {
    const proc = Bun.spawn(["bun", "run", "build"], {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, GEMINI_API_KEY: SECRET },
    });
    const code = await proc.exited;
    const stderr = await new Response(proc.stderr).text();
    expect(stderr).not.toContain(SECRET);
    if (code !== 0) throw new Error(stderr || "build failed");
  }
  const blob = readTree(dist);
  expect(blob).not.toContain(SECRET);
  expect(blob).not.toContain("GEMINI_API_KEY");
  expect(blob).not.toContain("@google/genai");
  expect(blob).not.toContain("decisions.create");
}, { timeout: 60_000 });

function readTree(dir: string): string {
  let blob = "";
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) blob += readTree(full);
    else if (/\.(js|css|html|svg)$/.test(entry)) blob += readFileSync(full, "utf8");
  }
  return blob;
}
