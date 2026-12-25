import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const videoDir = await mkdtemp(join(tmpdir(), "intellect-capture-"));

await mkdir(mediaDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1680 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 1680 } },
});
const page = await context.newPage();
const pageErrors: string[] = [];
page.on("pageerror", (error) => pageErrors.push(String(error)));
let webm = "";

try {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "INTELLECT-4 RLM Studio" }).waitFor();
  await page.getByText("replay fixture (hand-authored)").first().waitFor();
  await page.getByText("demo harness (not Prime Agent)").first().waitFor();
  await page.waitForTimeout(900);
  await page.locator("[data-preset='cross-document-synthesis']").click();
  await page.waitForTimeout(700);
  await page.locator("[data-preset='parallel-code-triage']").click();
  await page.waitForTimeout(700);
  await page.locator("[data-effort='low']").click();
  await page.getByRole("radio", { name: "low" }).or(page.locator("[data-effort='low'][data-state='on']")).first().waitFor();
  await page.waitForTimeout(1000);
  await page.locator("[data-effort='high']").click();
  await page.waitForTimeout(1000);
  await page.locator("[data-effort='max']").click();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Play trace" }).click();
  await page.locator("[data-panel='kernel']").getByText("triage-a.py").first().waitFor();
  await page.locator("[data-panel='variables']").getByText("sources").waitFor();
  await page.locator("[data-tree-state='fanout']").waitFor();
  await page.locator("[data-panel='tree']").scrollIntoViewIfNeeded();
  await page.locator("[data-panel='tree']").getByText("triage-a").first().waitFor();
  await page.waitForTimeout(800);
  await page.locator("[data-tree-state='merged']").waitFor();
  await page.locator("[data-panel='meter']").getByText("float index").waitFor();
  await page.locator("[data-panel='answer']").getByText("replay fixture (hand-authored)").waitFor();
  await page.locator("[data-panel='tree']").scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  const shot = join(mediaDir, "studio.png");
  await page.screenshot({ path: shot, fullPage: true });
  await assertNotBlank(shot);
  if (pageErrors.length > 0) throw new Error(pageErrors.join("\n"));
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) webm = await video.path();
}

if (!webm) throw new Error("Playwright did not write a video.");
const mp4 = join(mediaDir, "replay-run.mp4");
const rawMp4 = join(mediaDir, "replay-run.raw.mp4");
await transcode(webm, rawMp4);
const startAt = await firstLitSecond(rawMp4);
await trimStart(rawMp4, mp4, startAt);
await rm(rawMp4, { force: true });
await assertFramesLit(mp4);
await assertFirstFramesLit(mp4);
await rm(videoDir, { recursive: true, force: true });
console.log("captured media/studio.png and media/replay-run.mp4");

async function firstLitSecond(mp4: string): Promise<number> {
  const frameDir = await mkdtemp(join(tmpdir(), "intellect-lead-"));
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", mp4, "-vframes", "30", join(frameDir, "f%03d.png")],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error("lead-in extract failed");
  const frames = [...new Bun.Glob("f*.png").scanSync({ cwd: frameDir })].sort();
  let start = 0;
  for (const [index, frame] of frames.entries()) {
    const stats = await frameStats(join(frameDir, frame));
    if (stats.light < 0.92 && stats.dark < 0.85) {
      start = index / 25;
      break;
    }
  }
  await rm(frameDir, { recursive: true, force: true });
  return start;
}

async function trimStart(input: string, output: string, startAt: number): Promise<void> {
  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      startAt.toFixed(2),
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
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error(`trim exited ${code}`);
}

async function assertFirstFramesLit(mp4: string): Promise<void> {
  const frameDir = await mkdtemp(join(tmpdir(), "intellect-first-"));
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", mp4, "-vframes", "8", join(frameDir, "f%03d.png")],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error("first-frame extract failed");
  for await (const frame of new Bun.Glob("f*.png").scan({ cwd: frameDir })) {
    const stats = await frameStats(join(frameDir, frame));
    if (stats.light > 0.92) throw new Error(`${frame} is mostly white (${stats.light.toFixed(2)}).`);
    if (stats.dark > 0.85) throw new Error(`${frame} is mostly black (${stats.dark.toFixed(2)}).`);
  }
  await rm(frameDir, { recursive: true, force: true });
}

async function transcode(input: string, output: string): Promise<void> {
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", input, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error(`ffmpeg exited ${code}`);
}

async function assertNotBlank(png: string): Promise<void> {
  const stats = await frameStats(png);
  if (stats.dark > 0.85) throw new Error(`Screenshot is mostly black (${stats.dark.toFixed(2)}).`);
  if (stats.light > 0.92) throw new Error(`Screenshot is mostly white (${stats.light.toFixed(2)}).`);
}

async function assertFramesLit(mp4: string): Promise<void> {
  const frameDir = await mkdtemp(join(tmpdir(), "intellect-frames-"));
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", mp4, "-vf", "fps=2", join(frameDir, "f%03d.png")],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error(`frame extract exited ${code}`);
  const frames = new Bun.Glob("f*.png");
  let count = 0;
  for await (const frame of frames.scan({ cwd: frameDir })) {
    count += 1;
    const stats = await frameStats(join(frameDir, frame));
    if (stats.dark > 0.85) throw new Error(`${frame} is mostly black (${stats.dark.toFixed(2)}).`);
    if (stats.light > 0.92) throw new Error(`${frame} is mostly white (${stats.light.toFixed(2)}).`);
  }
  if (count < 6) throw new Error(`Expected several video frames, got ${count}.`);
  await rm(frameDir, { recursive: true, force: true });
}

async function frameStats(png: string): Promise<{ dark: number; light: number }> {
  const sample = join(tmpdir(), `intellect-sample-${crypto.randomUUID()}.rgb`);
  const width = 160;
  const height = 90;
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", png, "-vf", `scale=${width}:${height}`, "-f", "rawvideo", "-pix_fmt", "rgb24", sample],
    { stdout: "pipe", stderr: "pipe" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error("frame decode failed");
  const pixels = new Uint8Array(await Bun.file(sample).arrayBuffer());
  await rm(sample, { force: true });
  let dark = 0;
  let light = 0;
  const count = Math.floor(pixels.length / 3);
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (red < 16 && green < 16 && blue < 16) dark += 1;
    if (red > 245 && green > 245 && blue > 245) light += 1;
  }
  return { dark: dark / count, light: light / count };
}
