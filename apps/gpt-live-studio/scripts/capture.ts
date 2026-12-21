import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

import { spawnOwned } from "./proc.ts";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const videoDir = await mkdtemp(join(tmpdir(), "gpt-live-capture-"));

await mkdir(mediaDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();
const pageErrors: string[] = [];
page.on("pageerror", (error) => pageErrors.push(String(error)));
let webm = "";

try {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Talk while you show the sketch" }).waitFor();
  await page.getByText("simulated session (hand-authored)").first().waitFor();
  if ((await page.getByText("live GPT-Live-1.2").count()) !== 0) {
    throw new Error("Simulated mode must not say live GPT-Live-1.2.");
  }

  const canvas = page.locator("[data-sketch-canvas]");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas missing");
  await page.getByRole("button", { name: "box" }).click();
  await page.mouse.move(box.x + box.width * 0.58, box.y + box.height * 0.82);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.94);
  await page.mouse.up();
  await page.waitForTimeout(400);

  await page.getByRole("button", { name: "Webcam" }).click();
  await page.getByText("Simulated webcam preview").waitFor();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Screen" }).click();
  await page.getByText("Simulated screen preview").waitFor();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Canvas" }).click();
  await page.waitForTimeout(400);

  await page.locator("[data-eagerness]").click();
  await page.getByRole("option", { name: "high" }).click();
  await page.locator("[data-voice]").click();
  await page.getByRole("option", { name: "Aabha (Indian English)" }).click();
  await page.getByText("Changing speech eagerness or voice starts a new session.").waitFor();
  await page.waitForTimeout(400);

  await page.locator("[data-play-sim]").click();
  await page.getByText("Who owns the API gateway I just sketched?").waitFor({ timeout: 10_000 });
  await page.locator("[data-callout]").first().waitFor({ timeout: 10_000 });
  await page.getByText("lookup_service_owner(api-gateway)").first().waitFor();
  await page.locator("[data-cost]").getByText("Session cost · estimated from published pricing").waitFor();
  await page.locator("[data-cost]").getByText("seconds from simulated usage events (hand-authored)").waitFor();
  await page.locator("[data-waveform]").waitFor();
  await page.waitForTimeout(2500);
  await page.getByText("Billing API writes to the ledger DB.").waitFor({ timeout: 12_000 });
  await page.waitForTimeout(800);

  const shot = join(mediaDir, "studio.png");
  await page.screenshot({ path: shot, fullPage: false });
  await assertNotBlank(shot);
  if (pageErrors.length > 0) throw new Error(pageErrors.join("\n"));
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) webm = await video.path();
}

if (!webm) throw new Error("Playwright did not write a video.");
const mp4 = join(mediaDir, "simulated-run.mp4");
const trimSeconds = await leadingBlankSeconds(webm);
await transcode(webm, mp4, trimSeconds);
await assertFramesLit(mp4);
await assertFirstFramePainted(mp4);
await rm(videoDir, { recursive: true, force: true });

console.log("captured media/studio.png and media/simulated-run.mp4");

async function leadingBlankSeconds(input: string): Promise<number> {
  const frameDir = await mkdtemp(join(tmpdir(), "gpt-live-lead-"));
  const proc = spawnOwned(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", input, "-vf", "fps=25", "-frames:v", "40", join(frameDir, "f%03d.png")],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 20_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`lead-in extract exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  let index = 0;
  while (true) {
    const frame = join(frameDir, `f${String(index + 1).padStart(3, "0")}.png`);
    if (!(await Bun.file(frame).exists())) break;
    const white = await whitenessOf(frame);
    if (white < 0.97) {
      await rm(frameDir, { recursive: true, force: true });
      return index / 25;
    }
    index += 1;
  }
  await rm(frameDir, { recursive: true, force: true });
  throw new Error("Recording never painted the workbench.");
}

async function transcode(input: string, output: string, trimSeconds: number): Promise<void> {
  const proc = spawnOwned(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      trimSeconds.toFixed(3),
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

async function assertNotBlank(png: string): Promise<void> {
  const dark = await darknessOf(png);
  if (dark > 0.85) throw new Error(`Screenshot is mostly black (${dark.toFixed(2)}).`);
  const white = await whitenessOf(png);
  if (white > 0.97) throw new Error(`Screenshot is mostly white (${white.toFixed(2)}).`);
}

async function assertFirstFramePainted(mp4: string): Promise<void> {
  const frame = join(tmpdir(), `gpt-live-first-${crypto.randomUUID()}.png`);
  const proc = spawnOwned(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", mp4, "-frames:v", "1", frame],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 15_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`first frame extract exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  const white = await whitenessOf(frame);
  await rm(frame, { force: true });
  if (white > 0.97) throw new Error(`First video frame is still blank white (${white.toFixed(2)}).`);
}

async function assertFramesLit(mp4: string): Promise<void> {
  const frameDir = await mkdtemp(join(tmpdir(), "gpt-live-frames-"));
  const proc = spawnOwned(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", mp4, "-vf", "fps=1", join(frameDir, "f%03d.png")],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 30_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`frame extract exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  const frames = new Bun.Glob("f*.png");
  let count = 0;
  for await (const frame of frames.scan({ cwd: frameDir })) {
    count += 1;
    const dark = await darknessOf(join(frameDir, frame));
    if (dark > 0.85) throw new Error(`${frame} is mostly black (${dark.toFixed(2)}).`);
    const white = await whitenessOf(join(frameDir, frame));
    if (white > 0.97) throw new Error(`${frame} is mostly white (${white.toFixed(2)}).`);
  }
  if (count < 3) throw new Error(`Expected several video frames, got ${count}.`);
  await rm(frameDir, { recursive: true, force: true });
}

async function darknessOf(png: string): Promise<number> {
  const sample = join(tmpdir(), `gpt-live-sample-${crypto.randomUUID()}.rgb`);
  const width = 160;
  const height = 90;
  const proc = spawnOwned(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", png, "-vf", `scale=${width}:${height}`, "-f", "rawvideo", "-pix_fmt", "rgb24", sample],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 15_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`frame sample exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  const pixels = new Uint8Array(await Bun.file(sample).arrayBuffer());
  await rm(sample, { force: true });
  const count = Math.floor(pixels.length / 3);
  if (count < width * height * 0.9) throw new Error("frame decode was short");
  let black = 0;
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (red < 16 && green < 16 && blue < 16) black += 1;
  }
  return black / count;
}

async function whitenessOf(png: string): Promise<number> {
  const sample = join(tmpdir(), `gpt-live-white-${crypto.randomUUID()}.rgb`);
  const width = 160;
  const height = 90;
  const proc = spawnOwned(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", png, "-vf", `scale=${width}:${height}`, "-f", "rawvideo", "-pix_fmt", "rgb24", sample],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 15_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`white sample exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  const pixels = new Uint8Array(await Bun.file(sample).arrayBuffer());
  await rm(sample, { force: true });
  const count = Math.floor(pixels.length / 3);
  if (count < width * height * 0.9) throw new Error("frame decode was short");
  let white = 0;
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (red > 245 && green > 245 && blue > 245) white += 1;
  }
  return white / count;
}
