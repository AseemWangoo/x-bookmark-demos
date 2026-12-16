export const BLOCK_TYPES = ["audio", "document", "image", "video"] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

const IMAGE: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/webp": "image/webp",
  "image/heic": "image/heic",
  "image/heif": "image/heif",
  "image/gif": "image/gif",
  "image/bmp": "image/bmp",
  "image/tiff": "image/tiff",
  "image/tif": "image/tiff",
  "image/x-tiff": "image/tiff",
};

const AUDIO: Record<string, string> = {
  "audio/wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/mp3": "audio/mp3",
  "audio/mpeg": "audio/mpeg",
  "audio/aiff": "audio/aiff",
  "audio/x-aiff": "audio/aiff",
  "audio/aac": "audio/aac",
  "audio/ogg": "audio/ogg",
  "audio/flac": "audio/flac",
  "audio/m4a": "audio/m4a",
  "audio/x-m4a": "audio/m4a",
  "audio/mp4": "audio/m4a",
  "audio/opus": "audio/opus",
  "audio/webm": "audio/webm",
  "audio/l16": "audio/l16",
  "audio/alaw": "audio/alaw",
  "audio/mulaw": "audio/mulaw",
};

const VIDEO: Record<string, string> = {
  "video/mp4": "video/mp4",
  "video/mpeg": "video/mpeg",
  "video/mpg": "video/mpg",
  "video/mov": "video/mov",
  "video/quicktime": "video/mov",
  "video/avi": "video/avi",
  "video/x-msvideo": "video/avi",
  "video/msvideo": "video/avi",
  "video/x-flv": "video/x-flv",
  "video/webm": "video/webm",
  "video/wmv": "video/wmv",
  "video/x-ms-wmv": "video/wmv",
  "video/3gpp": "video/3gpp",
};

export type MimeMapping = {
  block: BlockType;
  mimeType: string;
};

const EXTENSIONS: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  heic: "image/heic",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  m4a: "audio/m4a",
  aac: "audio/aac",
  ogg: "audio/ogg",
  flac: "audio/flac",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  avi: "video/avi",
};

export function mimeFromName(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSIONS[ext] ?? null;
}

export function mapMime(mime: string): MimeMapping | null {
  const normalized = mime.toLowerCase().split(";")[0]?.trim() ?? "";
  if (!normalized) return null;
  if (normalized === "application/pdf") return { block: "document", mimeType: "application/pdf" };
  const image = IMAGE[normalized];
  if (image) return { block: "image", mimeType: image };
  const audio = AUDIO[normalized];
  if (audio) return { block: "audio", mimeType: audio };
  const video = VIDEO[normalized];
  if (video) return { block: "video", mimeType: video };
  return null;
}
