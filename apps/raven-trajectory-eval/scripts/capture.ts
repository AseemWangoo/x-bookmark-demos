import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "playwright";

import { spawnOwned } from "./proc.ts";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "media");
const videoDir = await mkdtemp(join(tmpdir(), "raven-capture-"));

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
  await page.getByRole("heading", { name: "Raven Trajectory Eval" }).waitFor();
  await page.locator("[data-cost-panel]").getByText("LangChain claim").first().waitFor();
  await page.getByText("5M tokens").waitFor();
  await page.getByText("77.3 vs Opus 5.5 85.3").waitFor();
  await page.getByText("$1.14 vs $497 per 1,000 trajectories").waitFor();
  await page.getByText("90% of Opus 5.5's accuracy at 450x lower cost").waitFor();
  const claims = await page.locator("[data-cost-panel]").innerText();
  if (claims.includes("0.5 s") || claims.includes("~0.5")) {
    throw new Error("Cost panel shows a 0.5s figure.");
  }
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: /Endless tool loop/ }).click();
  await page.getByText("lookup_order").first().waitFor();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Grade trajectory" }).click();
  await page.getByText("recorded fixture (hand-authored)").first().waitFor();
  await page.locator("[data-verdict='stuck_in_loop']").waitFor();
  await page.getByText("Yes · 0.97").waitFor();
  if ((await page.getByText("measured round trip").count()) !== 0) {
    throw new Error("Recorded run must not say measured round trip.");
  }
  await page.waitForTimeout(900);
  await page.locator("[data-evidence-chip]").first().click();
  await page.locator('[data-highlighted="true"]').waitFor();
  await page.locator(".evidence-mark").first().waitFor();
  await page.waitForTimeout(1400);
  const shot = join(mediaDir, "desk.png");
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
const mp4 = join(mediaDir, "grade-run.mp4");
await transcode(webm, mp4);
await assertFramesLit(mp4);
await rm(videoDir, { recursive: true, force: true });

console.log("captured media/desk.png and media/grade-run.mp4");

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

async function assertNotBlank(png: string): Promise<void> {
  const dark = await darknessOf(png);
  if (dark > 0.85) throw new Error(`Screenshot is mostly black (${dark.toFixed(2)}).`);
}

async function assertFramesLit(mp4: string): Promise<void> {
  const frameDir = await mkdtemp(join(tmpdir(), "raven-frames-"));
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
  }
  if (count < 3) throw new Error(`Expected several video frames, got ${count}.`);
  await rm(frameDir, { recursive: true, force: true });
}

async function darknessOf(png: string): Promise<number> {
  const sample = join(tmpdir(), `raven-sample-${crypto.randomUUID()}.rgb`);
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
