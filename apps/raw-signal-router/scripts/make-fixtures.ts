import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

import { recordedDocument, SAMPLES, type SampleSpec } from "../fixtures/catalog.ts";
import { spawnOwned } from "../server/proc.ts";

const root = join(import.meta.dir, "..");
const mediaDir = join(root, "fixtures/media");
const resultsDir = join(root, "fixtures/results");
const previewDir = join(root, "fixtures/previews");
const previewsOnly = process.argv.includes("--previews-only");

const FONT: Record<string, number[]> = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01111, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b01111],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01111, 0b10000, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  "0": [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  "1": [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  "2": [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  "3": [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  "4": [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  "5": [0b11111, 0b10000, 0b10000, 0b11110, 0b00001, 0b00001, 0b11110],
  "6": [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  "7": [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  "8": [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  "9": [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  ".": [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100],
  ",": [0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000],
  $: [0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100],
  "(": [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
  ")": [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
  ":": [0b00000, 0b01100, 0b01100, 0b00000, 0b01100, 0b01100, 0b00000],
  "/": [0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000],
  "-": [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
  "'": [0b00100, 0b00100, 0b01000, 0b00000, 0b00000, 0b00000, 0b00000],
};

const LANE: Record<SampleSpec["queue"], { ink: RGB; paper: RGB; accent: RGB; band: RGB }> = {
  billing: { ink: rgb("#431407"), paper: rgb("#fff7ed"), accent: rgb("#9a3412"), band: rgb("#fdba74") },
  bug: { ink: rgb("#4c0519"), paper: rgb("#fff1f2"), accent: rgb("#9f1239"), band: rgb("#fda4af") },
  sales: { ink: rgb("#172554"), paper: rgb("#eff6ff"), accent: rgb("#1e3a8a"), band: rgb("#93c5fd") },
  spam: { ink: rgb("#1c1917"), paper: rgb("#f5f5f4"), accent: rgb("#44403c"), band: rgb("#d6d3d1") },
};

type RGB = { r: number; g: number; b: number };

class Raster {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 4);
  }

  fill(color: RGB): void {
    for (let i = 0; i < this.px.length; i += 4) {
      this.px[i] = color.r;
      this.px[i + 1] = color.g;
      this.px[i + 2] = color.b;
      this.px[i + 3] = 255;
    }
  }

  rect(x: number, y: number, w: number, h: number, color: RGB): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(this.w, x + w);
    const y1 = Math.min(this.h, y + h);
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const i = (yy * this.w + xx) * 4;
        this.px[i] = color.r;
        this.px[i + 1] = color.g;
        this.px[i + 2] = color.b;
        this.px[i + 3] = 255;
      }
    }
  }

  text(value: string, x: number, y: number, scale: number, color: RGB): void {
    let cursor = x;
    for (const char of value) {
      if (char === " ") {
        cursor += 4 * scale;
        continue;
      }
      const glyph = FONT[char];
      if (!glyph) throw new Error(`Missing glyph for "${char}" in "${value}"`);
      for (let row = 0; row < glyph.length; row += 1) {
        const bits = glyph[row] ?? 0;
        for (let col = 0; col < 5; col += 1) {
          if (((bits >> (4 - col)) & 1) === 0) continue;
          this.rect(cursor + col * scale, y + row * scale, scale, scale, color);
        }
      }
      cursor += 6 * scale;
    }
  }

  png(): Uint8Array {
    return encodePng(this.w, this.h, this.px);
  }
}

await mkdir(mediaDir, { recursive: true });
await mkdir(resultsDir, { recursive: true });
await mkdir(previewDir, { recursive: true });

if (previewsOnly) {
  for (const sample of SAMPLES) {
    const preview = previewPng(sample);
    if (!preview) continue;
    await writeFile(join(previewDir, `${sample.name}.png`), preview);
    console.log(`preview ${sample.name}`);
  }
} else {
  await writeSamples();
}

async function writeSamples(): Promise<void> {
for (const sample of SAMPLES) {
  if (sample.mime === "application/pdf") {
    await writeFile(join(mediaDir, sample.name), buildPdf(sample));
  } else if (sample.mime === "image/png") {
    await writeFile(join(mediaDir, sample.name), drawStill(sample).png());
  } else if (sample.mime === "audio/wav") {
    await writeSpeech(sample);
  } else if (sample.mime === "video/mp4") {
    await writeClip(sample);
  } else {
    throw new Error(`No generator for ${sample.mime}`);
  }
  const preview = previewPng(sample);
  if (preview) await writeFile(join(previewDir, `${sample.name}.png`), preview);
  await writeFile(join(resultsDir, `${sample.name}.json`), `${JSON.stringify(recordedDocument(sample), null, 2)}\n`);
  console.log(sample.name);
}
}

function previewPng(sample: SampleSpec): Uint8Array | null {
  if (sample.mime === "application/pdf") return drawStill(sample).png();
  if (sample.mime === "video/mp4") return drawFrame(sample, 0, 12).png();
  return null;
}

function drawStill(sample: SampleSpec): Raster {
  const lane = LANE[sample.queue];
  const raster = new Raster(720, 460);
  raster.fill(lane.paper);
  raster.rect(0, 0, 720, 64, lane.accent);
  raster.rect(28, 22, 20, 20, lane.band);
  raster.text(sample.lines[0] ?? sample.title, 64, 20, 4, rgb("#fffaf5"));
  raster.rect(36, 96, 648, 320, rgb("#ffffff"));
  raster.rect(36, 96, 8, 320, lane.accent);
  sample.lines.slice(1).forEach((line, index) => {
    raster.text(line, 68, 128 + index * 48, 3, lane.ink);
  });
  return raster;
}

function drawFrame(sample: SampleSpec, frame: number, frames: number): Raster {
  const lane = LANE[sample.queue];
  const raster = new Raster(640, 360);
  raster.fill(lane.paper);
  raster.rect(0, 0, 640, 56, lane.accent);
  raster.text(sample.lines[0] ?? sample.title, 24, 16, 3, rgb("#fffaf5"));
  if (frame % 2 === 0) raster.rect(560, 18, 56, 22, lane.band);
  sample.lines.slice(1).forEach((line, index) => {
    raster.text(line, 32, 88 + index * 40, 3, lane.ink);
  });
  const width = Math.max(8, Math.round((576 * (frame + 1)) / frames));
  raster.rect(32, 300, width, 18, lane.accent);
  return raster;
}

async function writeClip(sample: SampleSpec): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "raw-signal-"));
  const frames = 12;
  try {
    for (let frame = 0; frame < frames; frame += 1) {
      const name = `frame-${String(frame).padStart(2, "0")}.png`;
      await writeFile(join(dir, name), drawFrame(sample, frame, frames).png());
    }
    await runCommand(
      [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        "8",
        "-i",
        join(dir, "frame-%02d.png"),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        join(mediaDir, sample.name),
      ],
      20_000,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function writeSpeech(sample: SampleSpec): Promise<void> {
  if (!sample.speech) throw new Error(`${sample.name} has no speech script.`);
  await runCommand(
    ["espeak-ng", "-w", join(mediaDir, sample.name), "-s", "148", "-v", "en-us", sample.speech],
    15_000,
  );
}

async function runCommand(command: string[], timeoutMs: number): Promise<void> {
  const proc = spawnOwned(command, { cwd: root, env: process.env });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      proc.stop();
      reject(new Error(`timed out: ${command[0]}`));
    }, timeoutMs);
  });
  try {
    const code = await Promise.race([proc.exited, timeout]);
    if (code !== 0) {
      proc.stop();
      throw new Error(`${command[0] ?? "command"} exited ${code}`);
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildPdf(sample: SampleSpec): Uint8Array {
  const stream = sample.lines
    .map((line, index) => {
      const size = index === 0 ? 20 : 13;
      const y = 740 - index * 28;
      return `BT /F1 ${size} Tf 64 ${y} Td (${pdfEscape(line)}) Tj ET`;
    })
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}

function pdfEscape(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

function rgb(hex: string): RGB {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function encodePng(width: number, height: number, pixels: Uint8Array): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (stride + 1);
    raw[row] = 0;
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), row + 1);
  }
  const compressed = deflateSync(raw);
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return concat([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", new Uint8Array()),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const crcInput = concat([typeBytes, data]);
  const crc = crc32(crcInput);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc);
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] ?? 0;
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
