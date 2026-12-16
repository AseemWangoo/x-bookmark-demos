import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

import { spawnOwned } from "../server/proc.ts";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const videoDir = await mkdtemp(join(tmpdir(), "raw-signal-capture-"));

await mkdir(mediaDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();

try {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Raw Signal Router" }).waitFor();
  await page.getByText("gemini-decision-2").first().waitFor();
  await page.getByText("publisher claim").first().waitFor();
  await page.getByText("120–170 ms").waitFor();
  if (await page.getByRole("button", { name: "Live", exact: true }).isEnabled()) {
    throw new Error("Live mode should stay off without a server key.");
  }
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Load sample batch" }).click();
  await page.getByText("24 files").waitFor();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Run batch" }).click();
  await page.getByText("Batch 24/24").waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: /Invoice 4412/ }).first().click();
  await page.getByText("recorded fixture (hand-authored)").first().waitFor();
  await page.getByText("recorded fixture latency").first().waitFor();
  await page.getByText("Shown as score + 1").first().waitFor();
  await page.getByText("paid-tier estimate").first().waitFor();
  await page.getByText("output $0").first().waitFor();
  const measured = await page.getByText("measured round trip").count();
  if (measured !== 0) throw new Error("Recorded run must not say measured round trip.");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(mediaDir, "desk-batch.png"), fullPage: false });
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  const webm = video ? await video.path() : "";
  if (!webm) throw new Error("Playwright did not write a video.");
  await transcode(webm, join(mediaDir, "batch-run.mp4"));
  await rm(videoDir, { recursive: true, force: true });
}

console.log("captured media/desk-batch.png and media/batch-run.mp4");

async function transcode(input: string, output: string): Promise<void> {
  const proc = spawnOwned(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      input,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      output,
    ],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 30_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`ffmpeg exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
}
