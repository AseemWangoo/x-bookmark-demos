import { z } from "zod";

import type { ImageMime, LayerKind, RunMode, UploadImage } from "./types.ts";

export const imageSchema = z.object({
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  dataBase64: z.string().trim().min(1).max(12_000_000),
});

export const decomposeSchema = z.object({
  mode: z.enum(["recorded", "live"]),
  fixtureId: z.string().trim().min(1).max(80).nullable(),
  image: imageSchema.nullable(),
  width: z.number().int().positive().max(8192).nullable(),
  height: z.number().int().positive().max(8192).nullable(),
});

export const recolorSchema = z.object({
  mode: z.enum(["recorded", "live"]),
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  dataBase64: z.string().trim().min(1).max(12_000_000),
  kind: z.enum(["background", "foreground", "text-raster"]),
  width: z.number().int().positive().max(8192),
  height: z.number().int().positive().max(8192),
  fixtureId: z.string().trim().min(1).max(80).nullable(),
});

export const svgRequestSchema = z.object({
  mode: z.enum(["recorded", "live"]),
  fixtureId: z.string().trim().min(1).max(80).nullable(),
  image: imageSchema.nullable(),
  width: z.number().int().positive().max(8192).nullable(),
  height: z.number().int().positive().max(8192).nullable(),
});

export const fixtureLayerSchema = z.object({
  file: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["background", "foreground", "text-raster"]),
  mime: z.enum(["image/png", "image/jpeg", "image/webp"]),
});

export const fixtureMetaSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  alt: z.string().min(1),
  provenance: z.literal("recorded fixture (hand-authored)"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  aspectRatio: z.string().min(1),
  layers: z.array(fixtureLayerSchema).min(2),
  svg: z
    .object({
      file: z.string().min(1),
      provenance: z.literal("recorded fixture (hand-authored)"),
    })
    .nullable(),
});

export type DecomposeRequest = {
  mode: RunMode;
  fixtureId: string | null;
  image: UploadImage | null;
  width: number | null;
  height: number | null;
};

export type RecolorRequest = {
  mode: RunMode;
  hex: string;
  mimeType: ImageMime;
  dataBase64: string;
  kind: LayerKind;
  width: number;
  height: number;
  fixtureId: string | null;
};

export type SvgRequest = DecomposeRequest;

export type FixtureLayerFile = {
  file: string;
  name: string;
  kind: LayerKind;
  mime: ImageMime;
};

export type FixtureMeta = {
  id: string;
  label: string;
  alt: string;
  provenance: "recorded fixture (hand-authored)";
  width: number;
  height: number;
  aspectRatio: string;
  layers: FixtureLayerFile[];
  svg: { file: string; provenance: "recorded fixture (hand-authored)" } | null;
};

export function stripDataUrl(value: string): string {
  const marker = "base64,";
  const index = value.indexOf(marker);
  if (value.startsWith("data:") && index >= 0) return value.slice(index + marker.length);
  return value.trim();
}
