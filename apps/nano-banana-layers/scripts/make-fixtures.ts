import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "../fixtures");

const FONT: Record<string, number[]> = {
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  I: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b11111],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
};

type RGB = { r: number; g: number; b: number; a?: number };

class Raster {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8ClampedArray(w * h * 4);
  }

  blend(x: number, y: number, color: RGB, coverage = 1): void {
    const alpha = ((color.a ?? 255) / 255) * coverage;
    if (alpha <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const dstA = this.px[i + 3]! / 255;
    const outA = alpha + dstA * (1 - alpha);
    if (outA <= 0) return;
    this.px[i] = Math.round((color.r * alpha + this.px[i]! * dstA * (1 - alpha)) / outA);
    this.px[i + 1] = Math.round((color.g * alpha + this.px[i + 1]! * dstA * (1 - alpha)) / outA);
    this.px[i + 2] = Math.round((color.b * alpha + this.px[i + 2]! * dstA * (1 - alpha)) / outA);
    this.px[i + 3] = Math.round(outA * 255);
  }

  fill(color: RGB): void {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) this.blend(x, y, color);
    }
  }

  verticalGradient(top: RGB, bottom: RGB): void {
    for (let y = 0; y < this.h; y++) {
      const t = this.h === 1 ? 0 : y / (this.h - 1);
      const color = {
        r: Math.round(top.r + (bottom.r - top.r) * t),
        g: Math.round(top.g + (bottom.g - top.g) * t),
        b: Math.round(top.b + (bottom.b - top.b) * t),
        a: 255,
      };
      for (let x = 0; x < this.w; x++) this.blend(x, y, color);
    }
  }

  circle(cx: number, cy: number, radius: number, color: RGB): void {
    const feather = 1.25;
    const x0 = Math.max(0, Math.floor(cx - radius - feather));
    const y0 = Math.max(0, Math.floor(cy - radius - feather));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + radius + feather));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + radius + feather));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const coverage = clamp((radius - d) / feather + 0.5, 0, 1);
        if (coverage > 0) this.blend(x, y, color, coverage);
      }
    }
  }

  roundRect(left: number, top: number, width: number, height: number, radius: number, color: RGB): void {
    const x0 = Math.max(0, Math.floor(left));
    const y0 = Math.max(0, Math.floor(top));
    const x1 = Math.min(this.w - 1, Math.ceil(left + width));
    const y1 = Math.min(this.h - 1, Math.ceil(top + height));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const coverage = roundRectCoverage(x, y, left, top, width, height, radius);
        if (coverage > 0) this.blend(x, y, color, coverage);
      }
    }
  }

  glyphText(text: string, x: number, y: number, scale: number, color: RGB): void {
    let cursor = x;
    for (const char of text) {
      const glyph = FONT[char];
      if (!glyph) {
        cursor += 6 * scale;
        continue;
      }
      for (let row = 0; row < glyph.length; row++) {
        const bits = glyph[row] ?? 0;
        for (let col = 0; col < 5; col++) {
          if (((bits >> (4 - col)) & 1) === 0) continue;
          this.roundRect(cursor + col * scale, y + row * scale, scale, scale, 0, color);
        }
      }
      cursor += 6 * scale;
    }
  }

  blit(other: Raster): void {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * other.w + x) * 4;
        const a = other.px[i + 3] ?? 0;
        if (a === 0) continue;
        this.blend(x, y, {
          r: other.px[i] ?? 0,
          g: other.px[i + 1] ?? 0,
          b: other.px[i + 2] ?? 0,
          a,
        });
      }
    }
  }

  async png(): Promise<Uint8Array> {
    return encodePng(this.w, this.h, this.px);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundRectCoverage(
  x: number,
  y: number,
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number,
): number {
  const px = x + 0.5;
  const py = y + 0.5;
  if (px < left || py < top || px > left + width || py > top + height) return 0;
  if (radius <= 0) return 1;
  const nx = clamp(px, left + radius, left + width - radius);
  const ny = clamp(py, top + radius, top + height - radius);
  const dist = Math.hypot(px - nx, py - ny);
  return clamp(radius + 0.75 - dist, 0, 1);
}

function rgb(hex: string, alpha = 255): RGB {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255, a: alpha };
}

async function encodePng(width: number, height: number, pixels: Uint8ClampedArray): Promise<Uint8Array> {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    raw[row] = 0;
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), row + 1);
  }
  const compressed = new Uint8Array(
    await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
  );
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
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i]!;
    for (let bit = 0; bit < 8; bit++) {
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

function studioPoster(): { layers: Raster[]; svg: string; width: number; height: number } {
  const width = 720;
  const height = 960;
  const background = new Raster(width, height);
  background.verticalGradient(rgb("#172033"), rgb("#3C2A22"));
  background.circle(360, 250, 280, rgb("#E7A15C", 70));
  background.circle(360, 250, 140, rgb("#F6D7A2", 40));

  const lamp = new Raster(width, height);
  lamp.circle(360, 248, 132, rgb("#F2C14E"));
  lamp.circle(360, 248, 78, rgb("#FFF6D4"));
  lamp.circle(404, 208, 16, rgb("#FFFFFF", 150));

  const ticket = new Raster(width, height);
  ticket.roundRect(72, 560, 576, 320, 28, rgb("#F6F0E6"));
  ticket.roundRect(96, 680, 528, 2, 0, rgb("#E4D8C8"));

  const ribbon = new Raster(width, height);
  ribbon.roundRect(72, 524, 576, 52, 8, rgb("#D24B2C"));

  const word = new Raster(width, height);
  const scale = 8;
  const text = "PIXELS";
  const textWidth = text.length * 6 * scale - scale;
  word.glyphText(text, Math.round((width - textWidth) / 2), 604, scale, rgb("#1A2332"));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <text id="headline" x="108" y="760" fill="#1A2332" font-family="Liberation Serif, Georgia, 'Times New Roman', serif" font-size="52" font-weight="600">Night market</text>
  <text id="detail" x="108" y="804" fill="#5C4636" font-family="Liberation Serif, Georgia, 'Times New Roman', serif" font-size="22">registered layers</text>
</svg>
`;
  return { layers: [background, lamp, ticket, ribbon, word], svg, width, height };
}

function productTile(): { layers: Raster[]; svg: string; width: number; height: number } {
  const width = 640;
  const height = 640;
  const background = new Raster(width, height);
  background.verticalGradient(rgb("#E7F3EC"), rgb("#C5DDD0"));
  background.circle(320, 300, 220, rgb("#FFFFFF", 40));

  const product = new Raster(width, height);
  product.roundRect(210, 150, 220, 300, 36, rgb("#1E6846"));
  product.roundRect(248, 118, 144, 56, 28, rgb("#2E8A5E"));
  product.circle(320, 250, 28, rgb("#F4D78A", 180));

  const badge = new Raster(width, height);
  badge.circle(470, 168, 62, rgb("#F4D78A"));
  badge.circle(470, 168, 46, rgb("#FFF8E8"));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <text id="label" x="320" y="548" text-anchor="middle" fill="#143528" font-family="Liberation Serif, Georgia, 'Times New Roman', serif" font-size="36" font-weight="600">Batch 04</text>
</svg>
`;
  return { layers: [background, product, badge], svg, width, height };
}

async function writeFixture(input: {
  id: string;
  label: string;
  alt: string;
  aspectRatio: string;
  names: string[];
  kinds: Array<"background" | "foreground" | "text-raster">;
  art: { layers: Raster[]; svg: string; width: number; height: number };
}): Promise<void> {
  const dir = join(root, input.id);
  await mkdir(dir, { recursive: true });
  const files: string[] = [];
  for (const [index, layer] of input.art.layers.entries()) {
    const file = `layer_${index}.png`;
    files.push(file);
    await Bun.write(join(dir, file), await layer.png());
  }
  const source = new Raster(input.art.width, input.art.height);
  for (const layer of input.art.layers) source.blit(layer);
  await Bun.write(join(dir, "source.png"), await source.png());
  await Bun.write(join(dir, "layers.svg"), input.art.svg);
  const meta = {
    id: input.id,
    label: input.label,
    alt: input.alt,
    provenance: "recorded fixture (hand-authored)",
    width: input.art.width,
    height: input.art.height,
    aspectRatio: input.aspectRatio,
    layers: input.art.layers.map((_, index) => ({
      file: files[index],
      name: input.names[index],
      kind: input.kinds[index],
      mime: "image/png",
    })),
    svg: { file: "layers.svg", provenance: "recorded fixture (hand-authored)" },
  };
  await Bun.write(join(dir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
}

await writeFixture({
  id: "studio-poster",
  label: "Night market poster",
  alt: "Hand-authored poster with a lamp, ribbon, ticket, and a pixel word",
  aspectRatio: "3:4",
  names: ["Inpainted background", "Lamp", "Ticket", "Ribbon", "Pixel word"],
  kinds: ["background", "foreground", "foreground", "foreground", "text-raster"],
  art: studioPoster(),
});

await writeFixture({
  id: "product-tile",
  label: "Batch tile",
  alt: "Hand-authored product tile with a bottle shape and a badge",
  aspectRatio: "1:1",
  names: ["Inpainted background", "Bottle", "Badge"],
  kinds: ["background", "foreground", "foreground"],
  art: productTile(),
});

console.log("wrote hand-authored fixtures");
