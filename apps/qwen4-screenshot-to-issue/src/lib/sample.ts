import { frameTimestamps, MAX_CLIP_SECONDS, MAX_FRAMES } from "../../shared/frames.ts";

export type DeskImage = {
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  dataBase64: string;
  dataUrl: string;
  label: string;
};

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_CLIP_BYTES = 20 * 1024 * 1024;

export async function readImageFile(file: File): Promise<DeskImage> {
  if (!IMAGE_TYPES.has(file.type)) throw new Error("Screenshot must be PNG, JPEG, or WEBP.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Screenshot must be 8 MB or smaller.");
  const dataUrl = await blobToDataUrl(file);
  return {
    mediaType: file.type as DeskImage["mediaType"],
    dataBase64: dataUrl.slice(dataUrl.indexOf(",") + 1),
    dataUrl,
    label: file.name,
  };
}

export async function sampleClip(file: File): Promise<DeskImage[]> {
  if (file.type !== "video/mp4" && file.type !== "video/webm") {
    throw new Error("Clip must be MP4 or WEBM. Frames are sampled in the browser.");
  }
  if (file.size > MAX_CLIP_BYTES) throw new Error("Clip must be 20 MB or smaller.");
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.style.position = "fixed";
  video.style.width = "320px";
  video.style.height = "180px";
  video.style.insetInlineStart = "-10000px";
  document.body.appendChild(video);
  const loaded = once(video, "loadeddata");
  video.src = url;
  try {
    await loaded;
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error("Could not read the clip duration.");
    }
    if (video.duration > MAX_CLIP_SECONDS) {
      throw new Error(`Clip must be ${MAX_CLIP_SECONDS} seconds or shorter.`);
    }
    const stamps = frameTimestamps(video.duration, MAX_FRAMES);
    const frames: DeskImage[] = [];
    for (const [index, atSec] of stamps.entries()) {
      const dataUrl = await captureFrame(video, atSec);
      frames.push({
        mediaType: "image/jpeg",
        dataUrl,
        dataBase64: dataUrl.slice(dataUrl.indexOf(",") + 1),
        label: `Frame ${index + 1} of ${stamps.length} at ${atSec.toFixed(2)}s`,
      });
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

async function captureFrame(video: HTMLVideoElement, atSec: number): Promise<string> {
  const target = Math.min(atSec, Math.max(0, video.duration - 0.05));
  await seek(video, target);
  await paintedFrame(video);
  let frame = drawFrame(video);
  if (frame.luma < 12) {
    await seek(video, Math.min(video.duration - 0.05, target + 0.2));
    await paintedFrame(video);
    frame = drawFrame(video);
  }
  return frame.dataUrl;
}

function paintedFrame(video: HTMLVideoElement): Promise<void> {
  const withCallback = video as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
  };
  return new Promise((resolve) => {
    const timer = setTimeout(finish, 300);
    function finish() {
      clearTimeout(timer);
      resolve();
    }
    if (withCallback.requestVideoFrameCallback) {
      withCallback.requestVideoFrameCallback(() => finish());
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => finish()));
  });
}

function drawFrame(video: HTMLVideoElement): { dataUrl: string; luma: number } {
  const canvas = document.createElement("canvas");
  const width = video.videoWidth || 960;
  const height = video.videoHeight || 540;
  const scale = Math.min(1, 960 / width);
  canvas.width = Math.max(2, Math.round(width * scale));
  canvas.height = Math.max(2, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not sample a frame.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let sum = 0;
  let count = 0;
  for (let index = 0; index < pixels.length; index += 64) {
    sum += (pixels[index] ?? 0) + (pixels[index + 1] ?? 0) + (pixels[index + 2] ?? 0);
    count += 3;
  }
  return { dataUrl: canvas.toDataURL("image/jpeg", 0.82), luma: count === 0 ? 0 : sum / count };
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) < 0.01 && video.readyState >= 2) return Promise.resolve();
  const pending = once(video, "seeked");
  video.currentTime = time;
  return pending;
}

function once(target: HTMLVideoElement, event: "loadeddata" | "seeked"): Promise<void> {
  if (event === "loadeddata" && target.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error("Timed out while reading the clip.")), 4_000);
    const finish = (error?: Error) => {
      clearTimeout(timer);
      target.removeEventListener(event, onOk);
      target.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onOk = () => finish();
    const onError = () => finish(new Error("Could not read the clip."));
    target.addEventListener(event, onOk, { once: true });
    target.addEventListener("error", onError, { once: true });
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(blob);
  });
}
