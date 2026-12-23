import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

import { spawnOwned } from "./proc.ts";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const videoDir = await mkdtemp(join(tmpdir(), "geist-highlight-capture-"));

await mkdir(mediaDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
const pageErrors: string[] = [];
page.on("pageerror", (error) => pageErrors.push(String(error)));
let webm = "";

try {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Geist Mono Highlight Lab" }).waitFor();
  await page.locator("[data-editor]").waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(400);

  const editor = page.locator("[data-editor]");
  await editor.click();
  await editor.press("End");
  await editor.type('\nconst live = "typed in the lab";\n', { delay: 35 });
  await page.waitForTimeout(500);

  await page.getByRole("radio", { name: "plain Geist Mono" }).click();
  await page.waitForTimeout(700);
  await page.getByRole("radio", { name: "Geist Mono Highlight" }).click();
  await page.waitForTimeout(500);

  await page.getByRole("button", { name: "Dracula" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Tokyo Night" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Vercel" }).click();
  await page.waitForTimeout(300);

  await page.getByRole("slider").nth(0).focus();
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await page.getByText("THME 1.5").waitFor();
  await page.waitForTimeout(600);

  await page.getByRole("slider").nth(1).focus();
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press("ArrowLeft");
  }
  await page.getByText("DPTH 80").waitFor();
  await page.waitForTimeout(500);

  await page.getByLabel("Dark palette").click();
  await page.waitForTimeout(700);
  await page.getByLabel("Dark palette").click();
  await page.waitForTimeout(400);

  for (const name of ["Python", "Rust", "SQL", "Bash", "JSON", "Prose stress test"]) {
    await page.getByRole("tab", { name }).click();
    await page.waitForTimeout(350);
  }
  await page.getByText("Prose stress test: shows where the model misreads ordinary words").waitFor();
  await page.waitForTimeout(500);

  await page.locator("[data-copy-css]").scrollIntoViewIfNeeded();
  await page.locator("[data-copy-css]").click();
  await page.getByRole("button", { name: "Copied" }).waitFor();
  await page.waitForTimeout(400);

  await page.getByRole("tab", { name: "TypeScript" }).click();
  await page.getByRole("button", { name: "Vercel" }).click();
  await page.getByRole("slider").nth(1).focus();
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await page.waitForTimeout(300);
  const shot = join(mediaDir, "lab.png");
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
const mp4 = join(mediaDir, "highlight-lab.mp4");
const trimSeconds = await leadingBlankSeconds(webm);
await transcode(webm, mp4, trimSeconds);
await assertFramesLit(mp4);
await assertFirstFramePainted(mp4);
await rm(videoDir, { recursive: true, force: true });

console.log("captured media/lab.png and media/highlight-lab.mp4");

async function leadingBlankSeconds(input: string): Promise<number> {
  const frameDir = await mkdtemp(join(tmpdir(), "geist-highlight-lead-"));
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
    if (!(await isBlankFrame(frame))) {
      await rm(frameDir, { recursive: true, force: true });
      return index / 25;
    }
    index += 1;
  }
  await rm(frameDir, { recursive: true, force: true });
  throw new Error("Recording never painted the lab.");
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
  const frame = join(tmpdir(), `geist-highlight-first-${crypto.randomUUID()}.png`);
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
  const blank = await isBlankFrame(frame);
  await rm(frame, { force: true });
  if (blank) throw new Error("First video frame is still blank.");
}

async function assertFramesLit(mp4: string): Promise<void> {
  const frameDir = await mkdtemp(join(tmpdir(), "geist-highlight-frames-"));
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
    const path = join(frameDir, frame);
    if (await isBlankFrame(path)) throw new Error(`${frame} is blank.`);
    const dark = await darknessOf(path);
    if (dark > 0.85) throw new Error(`${frame} is mostly black (${dark.toFixed(2)}).`);
    const white = await whitenessOf(path);
    if (white > 0.97) throw new Error(`${frame} is mostly white (${white.toFixed(2)}).`);
  }
  if (count < 3) throw new Error(`Expected several video frames, got ${count}.`);
  await rm(frameDir, { recursive: true, force: true });
}

async function isBlankFrame(png: string): Promise<boolean> {
  const white = await whitenessOf(png);
  if (white > 0.97) return true;
  const sample = join(tmpdir(), `geist-highlight-var-${crypto.randomUUID()}.rgb`);
  const proc = spawnOwned(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      png,
      "-vf",
      "scale=160:90",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      sample,
    ],
    { cwd: root, env: process.env },
  );
  const timer = setTimeout(() => proc.stop(), 15_000);
  try {
    const code = await proc.exited;
    if (code !== 0) throw new Error(`blank sample exited ${code}`);
  } finally {
    clearTimeout(timer);
  }
  const pixels = new Uint8Array(await Bun.file(sample).arrayBuffer());
  await rm(sample, { force: true });
  const count = Math.floor(pixels.length / 3);
  if (count < 1) return true;
  let sum = 0;
  let sumSq = 0;
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    sum += luma;
    sumSq += luma * luma;
  }
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  return variance < 18;
}

async function darknessOf(png: string): Promise<number> {
  return sampleRatio(png, (red, green, blue) => red < 16 && green < 16 && blue < 16);
}

async function whitenessOf(png: string): Promise<number> {
  return sampleRatio(png, (red, green, blue) => red > 245 && green > 245 && blue > 245);
}

async function sampleRatio(
  png: string,
  match: (red: number, green: number, blue: number) => boolean,
): Promise<number> {
  const sample = join(tmpdir(), `geist-highlight-sample-${crypto.randomUUID()}.rgb`);
  const width = 160;
  const height = 90;
  const proc = spawnOwned(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      png,
      "-vf",
      `scale=${width}:${height}`,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      sample,
    ],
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
  let hits = 0;
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (match(red, green, blue)) hits += 1;
  }
  return hits / count;
}
