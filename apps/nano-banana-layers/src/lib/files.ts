import type { ImageMime } from "../../shared/types.ts";

import { loadImage } from "./composite.ts";

export type LocalImage = {
  mimeType: ImageMime;
  dataBase64: string;
  dataUrl: string;
  width: number;
  height: number;
};

const MIMES = new Set<ImageMime>(["image/png", "image/jpeg", "image/webp"]);

export async function readImageFile(file: File): Promise<LocalImage> {
  if (!MIMES.has(file.type as ImageMime)) {
    throw new Error("Use a PNG, JPEG, or WebP.");
  }
  const dataUrl = await readDataUrl(file);
  const image = await loadImage(dataUrl);
  const marker = dataUrl.indexOf(",");
  return {
    mimeType: file.type as ImageMime,
    dataBase64: marker >= 0 ? dataUrl.slice(marker + 1) : dataUrl,
    dataUrl,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
}
