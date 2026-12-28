import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const VIEWPORT = { width: 1440, height: 1680 };
const executablePath = process.env.BLOODWRIGHT_DEMO_BROWSER ?? "/usr/bin/google-chrome";

await mkdir(mediaDir, { recursive: true });

const frames = await recordRun();
const mp4 = join(mediaDir, "comparison-run.mp4");
await encodeFrames(frames.dir, mp4);
await rm(frames.dir, { recursive: true, force: true });

const scan = await scanEveryFrame(mp4);
console.log(
  `frame scan: ${scan.frames} frames, max white jump ${scan.maxWhiteJump.toFixed(3)}, min layout width ${scan.minLayoutWidth.toFixed(3)}`,
);

await captureScreenshot();
console.log("captured media/comparison.png and media/comparison-run.mp4");

async function recordRun(): Promise<{ dir: string }> {
  const frameDir = await mkdtemp(join(tmpdir(), "bw-capture-"));
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  const sink = { dir: frameDir, index: 0 };
  try {
    await runFlow(page, true, sink);
    if (pageErrors.length > 0) throw new Error(pageErrors.join("\n"));
  } finally {
    await context.close();
    await browser.close();
  }
  if (sink.index < 6) throw new Error(`Expected a frame sequence, got ${sink.index}.`);
  return { dir: frameDir };
}

async function encodeFrames(frameDir: string, output: string): Promise<void> {
  const proc = Bun.spawn(
    [
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      "8",
      "-i",
      join(frameDir, "f%05d.png"),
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
  if (code !== 0) throw new Error(`ffmpeg exited ${code}`);
}

async function captureScreenshot(): Promise<void> {
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  try {
    await runFlow(page, false);
    const shot = join(mediaDir, "comparison.png");
    await page.evaluate("window.scrollTo(0, 0)");
    await page.screenshot({ path: shot, fullPage: true });
    await assertNotBlank(shot);
  } finally {
    await context.close();
    await browser.close();
  }
}

type FrameSink = { dir: string; index: number };

async function snap(page: Page, sink: FrameSink | undefined): Promise<void> {
  if (!sink) return;
  const path = join(sink.dir, `f${String(sink.index).padStart(5, "0")}.png`);
  await page.screenshot({ path });
  sink.index += 1;
}

async function hold(page: Page, sink: FrameSink | undefined, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await snap(page, sink);
    await page.waitForTimeout(120);
  }
}

async function waitForLane(page: Page, lane: string, sink: FrameSink | undefined): Promise<void> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    await snap(page, sink);
    if (await page.locator(`[data-lane='${lane}']`).getByText("done").count()) return;
    await page.waitForTimeout(120);
  }
  throw new Error(`${lane} did not finish`);
}

async function runFlow(page: Page, pause: boolean, sink?: FrameSink): Promise<void> {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Bloodwright Agent Diff" }).waitFor();
  await page.getByText("measured on this machine").first().waitFor();
  await page.getByText("Publisher claims (not measured here)").waitFor();
  await hold(page, sink, pause ? 800 : 0);
  await snap(page, sink);
  await page.locator("[data-run='comparison']").click();
  await waitForLane(page, "Lane 1", sink);
  await hold(page, sink, pause ? 600 : 0);
  await waitForLane(page, "Lane 2", sink);
  await page.locator("[data-panel='comparison']").getByText("Wall time").waitFor();
  await page.locator("[data-status='idle']").waitFor({ timeout: 90_000 });
  await hold(page, sink, pause ? 700 : 0);
  await page.locator("[data-panel='diff']").scrollIntoViewIfNeeded();
  await snap(page, sink);
  await page.getByRole("button", { name: "Snapshot shop" }).click();
  await hold(page, sink, pause ? 700 : 0);
  await page.getByRole("button", { name: "Snapshot search results" }).click();
  await hold(page, sink, pause ? 700 : 0);
  await page.getByRole("button", { name: "Snapshot cart" }).click();
  await hold(page, sink, pause ? 700 : 0);
  await page.getByRole("button", { name: "Snapshot confirmation" }).click();
  await hold(page, sink, pause ? 800 : 0);
  await page.locator("[data-panel='claims']").scrollIntoViewIfNeeded();
  await hold(page, sink, pause ? 600 : 0);
  await page.evaluate("window.scrollTo(0, 0)");
  await hold(page, sink, pause ? 400 : 0);
}

async function assertNotBlank(png: string): Promise<void> {
  const stats = await frameStats(png);
  if (stats.dark > 0.85) throw new Error(`Screenshot is mostly black (${stats.dark.toFixed(2)}).`);
  if (stats.light > 0.92) throw new Error(`Screenshot is mostly white (${stats.light.toFixed(2)}).`);
}

async function scanEveryFrame(mp4: string): Promise<{ frames: number; maxWhiteJump: number; minLayoutWidth: number }> {
  const frameDir = await mkdtemp(join(tmpdir(), "bw-all-frames-"));
  const proc = Bun.spawn(
    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", mp4, join(frameDir, "f%04d.png")],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  const code = await proc.exited;
  if (code !== 0) throw new Error("full frame extract failed");
  const frames = [...new Bun.Glob("f*.png").scanSync({ cwd: frameDir })].sort();
  if (frames.length < 6) throw new Error(`Expected every video frame, got ${frames.length}.`);

  let previousWhite: number | null = null;
  let maxWhiteJump = 0;
  let minLayoutWidth = 1;
  for (const [index, frame] of frames.entries()) {
    const stats = await frameStats(join(frameDir, frame));
    if (index < 5) {
      if (stats.light > 0.92) throw new Error(`${frame} is mostly white (${stats.light.toFixed(2)}).`);
      if (stats.dark > 0.85) throw new Error(`${frame} is mostly black (${stats.dark.toFixed(2)}).`);
    }
    if (stats.dark > 0.85) throw new Error(`${frame} is mostly black (${stats.dark.toFixed(2)}).`);
    if (stats.light > 0.92) throw new Error(`${frame} is mostly white (${stats.light.toFixed(2)}).`);
    if (previousWhite !== null) {
      const jump = stats.light - previousWhite;
      if (jump > maxWhiteJump) maxWhiteJump = jump;
      if (jump > 0.2) {
        throw new Error(`${frame} white share jumped by ${(jump * 100).toFixed(1)} points.`);
      }
    }
    previousWhite = stats.light;
    if (stats.layoutWidth < minLayoutWidth) minLayoutWidth = stats.layoutWidth;
    if (stats.layoutWidth < 0.55) {
      throw new Error(`${frame} layout width collapsed to ${stats.layoutWidth.toFixed(2)}.`);
    }
  }
  await rm(frameDir, { recursive: true, force: true });
  return { frames: frames.length, maxWhiteJump, minLayoutWidth };
}

async function frameStats(png: string): Promise<{ dark: number; light: number; layoutWidth: number }> {
  const sample = join(tmpdir(), `bw-sample-${crypto.randomUUID()}.rgb`);
  const width = 160;
  const height = 180;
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
  const columnInk = new Array<number>(width).fill(0);
  for (let index = 0; index < pixels.length; index += 3) {
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (red < 16 && green < 16 && blue < 16) dark += 1;
    const isWhite = red > 245 && green > 245 && blue > 245;
    if (isWhite) light += 1;
    else columnInk[(index / 3) % width] += 1;
  }
  const gutter = 12;
  let rightmost = 0;
  for (let x = 0; x < width - gutter; x += 1) {
    if ((columnInk[x] ?? 0) / height > 0.15) rightmost = x;
  }
  return { dark: dark / count, light: light / count, layoutWidth: (rightmost + 1) / width };
}
