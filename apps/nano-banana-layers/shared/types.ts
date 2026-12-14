export const MODEL_ID = "gemini-nano-banana-3";
export const RUN_COMMAND = "cd apps/nano-banana-layers && bun install && bun run dev";
export const RECORDED_PROVENANCE = "recorded fixture (hand-authored)";
export const LIVE_PROVENANCE = "live Nano Banana 3";
export const LIVE_TIMEOUT_MS = 300_000;
export const DEFAULT_FIXTURE_ID = "studio-poster";

export type RunMode = "recorded" | "live";

export type LayerKind = "background" | "foreground" | "text-raster";

export type LayerPayload = {
  index: number;
  name: string;
  mime: string;
  dataUrl: string;
  kind: LayerKind;
  editableText: false;
};

export type SvgText = {
  id: string;
  text: string;
};

export type SvgPayload = {
  mime: "image/svg+xml";
  markup: string;
  texts: SvgText[];
  provenance: string;
};

export type Claim = {
  source: string;
  text: string;
  label: "publisher claim";
  cite: string;
};

export type FallbackNotice = {
  notice: string;
};

export type DecomposeResponse = {
  mode: RunMode;
  provenance: string;
  model: typeof MODEL_ID;
  fallback: FallbackNotice | null;
  fixtureId: string | null;
  width: number;
  height: number;
  aspectRatio: string;
  layers: LayerPayload[];
  svg: SvgPayload | null;
  claims: Claim[];
};

export type StatusFixture = {
  id: string;
  label: string;
  alt: string;
  provenance: string;
  width: number;
  height: number;
  aspectRatio: string;
};

export type StatusPayload = {
  model: typeof MODEL_ID;
  defaultMode: "recorded";
  modeLabel: "recorded";
  liveAvailable: boolean;
  command: typeof RUN_COMMAND;
  claims: Claim[];
  fixtures: StatusFixture[];
};

export type RecolorResponse = {
  applied: boolean;
  mode: RunMode;
  provenance: string;
  fallback: FallbackNotice | null;
  mime: string | null;
  dataUrl: string | null;
  label: "model recolour (live)";
};

export type SvgResponse = {
  applied: boolean;
  mode: RunMode;
  provenance: string;
  fallback: FallbackNotice | null;
  svg: SvgPayload | null;
};

export type ImageMime = "image/png" | "image/jpeg" | "image/webp";

export type UploadImage = {
  mimeType: ImageMime;
  dataBase64: string;
};
