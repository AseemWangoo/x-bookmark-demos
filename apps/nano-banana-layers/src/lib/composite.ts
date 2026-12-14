import type { LayerKind } from "../../shared/types.ts";

export type PaintableLayer = {
  kind: LayerKind;
  visible: boolean;
  tint: string | null;
  contain: boolean;
  image: HTMLImageElement | null;
};

export type StackExtras = {
  includeBackground: boolean;
  svg: HTMLImageElement | null;
  overlayText: string;
  overlayVisible: boolean;
};

export function renderStack(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layers: PaintableLayer[],
  extras: StackExtras,
): void {
  ctx.clearRect(0, 0, width, height);
  for (const layer of layers) {
    if (!layer.visible || !layer.image) continue;
    if (!extras.includeBackground && layer.kind === "background") continue;
    drawLayer(ctx, layer.image, width, height, layer.tint, layer.contain);
  }
  if (extras.svg) ctx.drawImage(extras.svg, 0, 0, width, height);
  if (extras.overlayVisible && extras.overlayText.trim()) {
    drawOverlay(ctx, width, height, extras.overlayText.trim());
  }
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  tint: string | null,
  contain: boolean,
): void {
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const local = off.getContext("2d");
  if (!local) return;
  if (contain) {
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const dw = image.naturalWidth * scale;
    const dh = image.naturalHeight * scale;
    local.drawImage(image, (width - dw) / 2, (height - dh) / 2, dw, dh);
  } else {
    local.drawImage(image, 0, 0, width, height);
  }
  if (tint) {
    local.globalCompositeOperation = "source-atop";
    local.fillStyle = tint;
    local.globalAlpha = 0.55;
    local.fillRect(0, 0, width, height);
  }
  ctx.drawImage(off, 0, 0);
}

function drawOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, text: string): void {
  ctx.save();
  ctx.font = "600 28px 'Liberation Serif', Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const metrics = ctx.measureText(text);
  const padX = 14;
  const boxWidth = Math.min(width - 24, metrics.width + padX * 2);
  const boxHeight = 40;
  const x = (width - boxWidth) / 2;
  const y = height - 28 - boxHeight;
  ctx.fillStyle = "rgba(255, 250, 242, 0.92)";
  ctx.fillRect(x, y, boxWidth, boxHeight);
  ctx.fillStyle = "#1A2332";
  ctx.fillText(text, width / 2, y + 28, boxWidth - 8);
  ctx.restore();
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode an image."));
    image.src = url;
  });
}

export async function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
  if (!blob) throw new Error("Could not encode the PNG.");
  return blob;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
