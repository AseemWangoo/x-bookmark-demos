import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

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
  await page.getByText("publisher claim").first().waitFor();
  if (await page.getByRole("button", { name: "Live", exact: true }).isEnabled()) {
    throw new Error("Live mode should stay off without a server key.");
  }
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load sample batch" }).click();
  await page.getByText("24 files").waitFor();
  await page.locator("[data-preview]").waitFor();
  await assertPreviewLit(page);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Run batch" }).click();
  await page.getByText("Batch 24/24").waitFor({ timeout: 20_000 });
  await page.getByText("recorded fixture (hand-authored)").first().waitFor();
  await assertPreviewLit(page);
  await page.waitForTimeout(1800);
  await openSample(page, "Overdue voicemail");
  await page.locator("audio").waitFor();
  await page.getByText("recorded fixture latency").first().waitFor();
  await page.waitForTimeout(2200);
  await openSample(page, "Portal charge");
  await page.locator("img[data-preview]").waitFor();
  await assertPreviewLit(page);
  await page.waitForTimeout(2200);
  await openSample(page, "Overdue clip");
  const video = page.locator("video[data-preview]");
  await video.waitFor();
  await video.evaluate((node) => {
    const clip = node as HTMLVideoElement;
    clip.muted = true;
    return clip.play();
  });
  await assertPreviewLit(page);
  await page.waitForTimeout(2800);
  const measured = await page.getByText("measured round trip").count();
  if (measured !== 0) throw new Error("Recorded run must not say measured round trip.");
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

async function openSample(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(title) }).first().click();
  await page.getByRole("heading", { name: title }).waitFor();
}

async function assertPreviewLit(page: Page): Promise<void> {
  let dark = 1;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    dark = await previewDarkness(page);
    if (dark <= 0.85) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`Preview is a black rectangle (${dark.toFixed(2)}).`);
}

async function previewDarkness(page: Page): Promise<number> {
  return page.locator("[data-preview]").evaluate((node) => {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const context = canvas.getContext("2d");
    if (!context) return 1;
    const media = node instanceof HTMLImageElement || node instanceof HTMLVideoElement ? node : node.querySelector("img, video");
    if (media instanceof HTMLImageElement || media instanceof HTMLVideoElement) {
      if (media instanceof HTMLImageElement && !media.complete) return 1;
      try {
        context.drawImage(media, 0, 0, 48, 32);
      } catch {
        return 0;
      }
    } else {
      return 0;
    }
    const pixels = context.getImageData(0, 0, 48, 32).data;
    let black = 0;
    const count = pixels.length / 4;
    for (let index = 0; index < pixels.length; index += 4) {
      const red = pixels[index] ?? 0;
      const green = pixels[index + 1] ?? 0;
      const blue = pixels[index + 2] ?? 0;
      if (red < 16 && green < 16 && blue < 16) black += 1;
    }
    return black / count;
  });
}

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
