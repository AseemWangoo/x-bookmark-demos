import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const root = path.resolve(import.meta.dir, "..");
const mediaDir = path.join(root, "media");
const videoDir = path.join(mediaDir, ".playwright");
const baseUrl = "http://127.0.0.1:5173";

await mkdir(mediaDir, { recursive: true });
await rm(videoDir, { recursive: true, force: true });
await mkdir(videoDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();
const video = page.video();

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Nano Banana Layers" }).waitFor();
await page.getByText("recorded", { exact: true }).first().waitFor();
await page.waitForTimeout(600);

await page.locator('[data-sample-id="studio-poster"]').click();
await page.locator(".stage-frame img").waitFor();
await page.waitForTimeout(1100);

await page.locator('[data-action="split"]').click();
await page.locator("canvas").waitFor();
await page.getByText("Pixel word").waitFor();
await page.getByText("Night market").waitFor();
await page.waitForTimeout(1200);

const ribbon = page.locator('[data-action="visibility"][data-layer-index="3"]');
await ribbon.scrollIntoViewIfNeeded();
await ribbon.click();
await page.waitForTimeout(1000);

const tint = page.locator('[data-action="local-tint"][data-layer-index="1"]');
await tint.scrollIntoViewIfNeeded();
await page.locator('[data-action="tint-color"][data-layer-index="1"]').fill("#1B4F9C");
await tint.check();
await page.locator('[data-action="tint-hex"][data-layer-index="1"]').waitFor();
await page.waitForTimeout(1100);

await page.locator('[data-action="export-composite"]').click();
await page.locator('[data-export-note]').filter({ hasText: "Exported stacked composite." }).waitFor();
await page.locator('[data-export-note]').scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(mediaDir, "screenshot.png") });

await page.locator('[data-action="export-transparent"]').click();
await page.locator('[data-export-note]').filter({ hasText: "Exported transparent PNG." }).waitFor();
await page.waitForTimeout(700);

await context.close();
await browser.close();

const rawVideo = await video?.path();
if (!rawVideo) throw new Error("Playwright did not produce a video.");
const ffmpeg = Bun.spawn(
  [
    "ffmpeg",
    "-y",
    "-i",
    rawVideo,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "22",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    path.join(mediaDir, "demo.mp4"),
  ],
  { stdout: "inherit", stderr: "inherit" },
);
if ((await ffmpeg.exited) !== 0) throw new Error("ffmpeg conversion failed.");
await rm(videoDir, { recursive: true, force: true });
console.log("captured media/screenshot.png and media/demo.mp4");
