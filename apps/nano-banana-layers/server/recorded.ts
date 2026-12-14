import { readdirSync } from "node:fs";
import { join } from "node:path";

import { PUBLISHER_CLAIMS } from "../shared/claims.ts";
import { fixtureMetaSchema, type FixtureMeta } from "../shared/schema.ts";
import { readSvgTexts } from "../shared/svg.ts";
import {
  MODEL_ID,
  RECORDED_PROVENANCE,
  type DecomposeResponse,
  type LayerPayload,
  type SvgPayload,
} from "../shared/types.ts";
import { toDataUrl } from "./layers.ts";

export function fixturesRoot(): string {
  return join(import.meta.dir, "../fixtures");
}

export async function loadFixtures(root = fixturesRoot()): Promise<FixtureMeta[]> {
  const ids = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const fixtures: FixtureMeta[] = [];
  for (const id of ids) {
    const raw: unknown = JSON.parse(await Bun.file(join(root, id, "meta.json")).text());
    const parsed = fixtureMetaSchema.parse(raw);
    if (parsed.id !== id) throw new Error(`Fixture folder ${id} does not match meta id ${parsed.id}`);
    fixtures.push(parsed);
  }
  return fixtures;
}

export function fixtureById(fixtures: FixtureMeta[], id: string | null): FixtureMeta | null {
  if (!id) return null;
  return fixtures.find((fixture) => fixture.id === id) ?? null;
}

export async function recordedResponse(
  fixture: FixtureMeta,
  root = fixturesRoot(),
): Promise<DecomposeResponse> {
  const dir = join(root, fixture.id);
  const layers: LayerPayload[] = [];
  for (const [index, layer] of fixture.layers.entries()) {
    const bytes = await Bun.file(join(dir, layer.file)).bytes();
    layers.push({
      index,
      name: layer.name,
      mime: layer.mime,
      dataUrl: toDataUrl(layer.mime, Buffer.from(bytes).toString("base64")),
      kind: layer.kind,
      editableText: false,
    });
  }
  const svg = fixture.svg
    ? await readSvg(dir, fixture.svg.file, fixture.svg.provenance)
    : null;
  return {
    mode: "recorded",
    provenance: RECORDED_PROVENANCE,
    model: MODEL_ID,
    fallback: null,
    fixtureId: fixture.id,
    width: fixture.width,
    height: fixture.height,
    aspectRatio: fixture.aspectRatio,
    layers,
    svg,
    claims: PUBLISHER_CLAIMS,
  };
}

async function readSvg(dir: string, file: string, provenance: string): Promise<SvgPayload> {
  const markup = await Bun.file(join(dir, file)).text();
  return {
    mime: "image/svg+xml",
    markup,
    texts: readSvgTexts(markup),
    provenance,
  };
}
