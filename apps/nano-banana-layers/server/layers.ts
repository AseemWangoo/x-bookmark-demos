import type { LayerKind } from "../shared/types.ts";

export type ModelPart = {
  thought?: boolean;
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
};

export type ModelResponse = {
  candidates?: Array<{
    content?: {
      parts?: ModelPart[];
    };
  }>;
};

export type ParsedImage = {
  index: number;
  name: string;
  mime: string;
  dataBase64: string;
  kind: LayerKind;
};

export const DECOMPOSE_LAYER_NAMES = [
  "Inpainted background",
  "Subject",
  "Graphic accents",
  "Raster text",
] as const;

export function kindForLayer(index: number, name: string): LayerKind {
  if (index === 0) return "background";
  if (/raster text/i.test(name)) return "text-raster";
  return "foreground";
}

export function partsFromResponse(response: ModelResponse): ModelPart[] {
  return response.candidates?.[0]?.content?.parts ?? [];
}

/**
 * Non-thought inline images, in response order. Index 0 is the background.
 * Thought parts are dropped even when they carry inlineData. SVG parts are
 * pulled out and do not take a z-index.
 */
export function parseLayerParts(
  parts: ModelPart[],
  names: readonly string[] = DECOMPOSE_LAYER_NAMES,
): { images: ParsedImage[]; svgMarkup: string | null; notes: string[] } {
  const images: ParsedImage[] = [];
  let svgMarkup: string | null = null;
  const notes: string[] = [];
  for (const part of parts) {
    if (part.thought) continue;
    const inline = part.inlineData;
    if (!inline?.data) {
      if (part.text?.trim()) notes.push(part.text.trim());
      continue;
    }
    const mime = inline.mimeType || "application/octet-stream";
    if (mime === "image/svg+xml") {
      svgMarkup = decodeSvg(inline.data);
      continue;
    }
    const index = images.length;
    const name = names[index] ?? (index === 0 ? "Background" : `Layer ${index}`);
    images.push({
      index,
      name,
      mime,
      dataBase64: inline.data,
      kind: kindForLayer(index, name),
    });
  }
  return { images, svgMarkup, notes };
}

export function toDataUrl(mime: string, base64: string): string {
  return `data:${mime};base64,${base64}`;
}

function decodeSvg(data: string): string {
  const trimmed = data.trim();
  if (trimmed.startsWith("<")) return trimmed;
  return new TextDecoder().decode(Buffer.from(trimmed, "base64"));
}
