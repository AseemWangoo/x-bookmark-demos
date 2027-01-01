import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const VIEWPORT = { width: 1440, height: 1100 };
const executablePath = process.env.BLOOD_DEMO_BROWSER ?? "/usr/bin/google-chrome";

await mkdir(mediaDir, { recursive: true });

const frames = await recordRun();
const mp4 = join(mediaDir, "arena-run.mp4");
await encodeFrames(frames.dir, mp4);
await rm(frames.dir, { recursive: true, force: true });

const scan = await scanEveryFrame(mp4);
console.log(
  `frame scan: ${scan.frames} frames, min mean ${scan.minMean.toFixed(1)}, max mean ${scan.maxMean.toFixed(1)}, max jump ${scan.maxJump.toFixed(1)}`,
);
if (scan.blankish > 0) throw new Error(`found ${scan.blankish} blank/white/black frames`);
if (scan.maxJump > 80) throw new Error(`layout flash or jump too large: ${scan.maxJump}`);

await captureScreenshot();
console.log("captured media/arena.png and media/arena-run.mp4");

async function recordRun(): Promise<{ dir: string }> {
  const frameDir = await mkdtemp(join(tmpdir(), "blood-arena-"));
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
  if (sink.index < 8) throw new Error(`Expected a frame sequence, got ${sink.index}.`);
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
    await page.evaluate("window.scrollTo(0, 0)");
    await page.screenshot({ path: join(mediaDir, "arena.png"), fullPage: true });
  } finally {
    await context.close();
    await browser.close();
  }
}

async function runFlow(
  page: Page,
  record: boolean,
  sink?: { dir: string; index: number },
): Promise<void> {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Blood WASM Arena" }).waitFor();
  await page.getByTestId("status").waitFor();
  await page.waitForFunction(() => {
    const el = document.querySelector("[data-testid=status]");
    return !!el && /Ready|Loaded/.test(el.textContent ?? "");
  });
  await snap(page, record, sink);
  await page.getByTestId("sample-select").click();
  await page.getByRole("option", { name: /Article/ }).click();
  await page.waitForFunction(() => {
    const el = document.querySelector("[data-testid=status]");
    return !!el && /Loaded/.test(el.textContent ?? "");
  });
  await snap(page, record, sink);
  await page.getByTestId("run").click();
  await page.getByTestId("parity").waitFor({ timeout: 20000 });
  await page.getByTestId("blood-median").waitFor();
  await page.getByTestId("js-median").waitFor();
  const parity = await page.getByTestId("parity").innerText();
  if (!parity.includes("identical output")) {
    throw new Error(`expected identical output, got ${parity}`);
  }
  await snap(page, record, sink);
  await page.getByTestId("timings").scrollIntoViewIfNeeded();
  await snap(page, record, sink);
  await page.getByTestId("sources").scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await snap(page, record, sink);
  await page.evaluate("window.scrollTo(0, 0)");
  await snap(page, record, sink);
}

async function snap(
  page: Page,
  record: boolean,
  sink?: { dir: string; index: number },
): Promise<void> {
  if (!record || !sink) return;
  for (let i = 0; i < 4; i++) {
    const name = `f${String(sink.index).padStart(5, "0")}.png`;
    await page.screenshot({ path: join(sink.dir, name) });
    sink.index += 1;
  }
}

async function scanEveryFrame(mp4: string): Promise<{
  frames: number;
  minMean: number;
  maxMean: number;
  maxJump: number;
  blankish: number;
}> {
  const probe = Bun.spawnSync([
    "ffprobe",
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height,nb_frames",
    "-of",
    "csv=p=0",
    mp4,
  ]);
  const [widthStr, heightStr] = probe.stdout.toString().trim().split(",");
  const width = Number(widthStr);
  const height = Number(heightStr);
  const raw = Bun.spawnSync([
    "ffmpeg",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    mp4,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
  if (raw.exitCode !== 0) throw new Error("ffmpeg raw dump failed");
  const buf = raw.stdout;
  const frameSize = width * height * 3;
  const frames = Math.floor(buf.byteLength / frameSize);
  let minMean = 255;
  let maxMean = 0;
  let maxJump = 0;
  let blankish = 0;
  let prev: number | null = null;
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * frameSize;
    for (let i = 0; i < frameSize; i += 3) {
      sum += (buf[start + i]! + buf[start + i + 1]! + buf[start + i + 2]!) / 3;
    }
    const mean = sum / (width * height);
    minMean = Math.min(minMean, mean);
    maxMean = Math.max(maxMean, mean);
    if (mean < 8 || mean > 247) blankish += 1;
    if (prev != null) maxJump = Math.max(maxJump, Math.abs(mean - prev));
    prev = mean;
  }
  return { frames, minMean, maxMean, maxJump, blankish };
}
