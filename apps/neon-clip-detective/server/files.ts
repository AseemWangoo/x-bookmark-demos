import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { FIXTURES, fixtureById, type Fixture } from "../shared/catalog.ts";
import type { MediaKind, OfficialMime } from "../shared/types.ts";
import type { LoadedMedia } from "./media.ts";

const appRoot = fileURLToPath(new URL("../", import.meta.url));

export function fixtureFilePath(file: string): string {
  return join(appRoot, "public", "fixtures", file);
}

export async function readFixture(fixture: Fixture): Promise<LoadedMedia> {
  const bytes = new Uint8Array(await Bun.file(fixtureFilePath(fixture.file)).bytes());
  return {
    id: fixture.id,
    kind: fixture.kind,
    mimeType: fixture.mimeType,
    filename: fixture.file,
    bytes,
    durationSec: fixture.durationSec,
    pageCount: fixture.pageCount,
    title: fixture.title,
    src: fixture.src,
    poster: fixture.poster,
    captions: fixture.captions,
    transcript: fixture.transcript,
  };
}

export function listFixtureViews() {
  return FIXTURES.map((fixture) => ({
    id: fixture.id,
    kind: fixture.kind,
    title: fixture.title,
    mimeType: fixture.mimeType,
    src: fixture.src,
    poster: fixture.poster,
    captions: fixture.captions,
    durationSec: fixture.durationSec,
    pageCount: fixture.pageCount,
    transcript: fixture.transcript,
    question: fixture.question,
  }));
}

export async function loadFixtureById(id: string): Promise<LoadedMedia | undefined> {
  const fixture = fixtureById(id);
  if (!fixture) return undefined;
  return readFixture(fixture);
}

const MIME_MAP: Record<string, { kind: MediaKind; mimeType: OfficialMime }> = {
  "video/mp4": { kind: "video", mimeType: "video/mp4" },
  "audio/wav": { kind: "audio", mimeType: "audio/wav" },
  "audio/wave": { kind: "audio", mimeType: "audio/wav" },
  "audio/x-wav": { kind: "audio", mimeType: "audio/wav" },
  "audio/mpeg": { kind: "audio", mimeType: "audio/mpeg" },
  "audio/mp3": { kind: "audio", mimeType: "audio/mpeg" },
  "application/pdf": { kind: "pdf", mimeType: "application/pdf" },
};

export function classifyUpload(name: string, mimeType: string): { kind: MediaKind; mimeType: OfficialMime } | undefined {
  const normalized = mimeType.trim().toLowerCase();
  const direct = MIME_MAP[normalized];
  if (direct) return direct;
  const lower = name.toLowerCase();
  if (lower.endsWith(".mp4")) return MIME_MAP["video/mp4"];
  if (lower.endsWith(".wav")) return MIME_MAP["audio/wav"];
  if (lower.endsWith(".mp3")) return MIME_MAP["audio/mpeg"];
  if (lower.endsWith(".pdf")) return MIME_MAP["application/pdf"];
  return undefined;
}

export function decodeBase64(dataBase64: string): Uint8Array {
  const buffer = Buffer.from(dataBase64, "base64");
  return new Uint8Array(buffer);
}
