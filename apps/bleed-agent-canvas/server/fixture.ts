import { join } from "node:path";

import { fixtureBadge } from "../shared/labels.ts";
import type { FixtureSession } from "../shared/types.ts";

const root = join(import.meta.dir, "..");
export const FIXTURE_DIR = join(root, "fixtures");

export async function loadFixtureSession(): Promise<FixtureSession> {
  const file = Bun.file(join(FIXTURE_DIR, "session.json"));
  if (!(await file.exists())) throw new Error("Fixture session.json is missing");
  return (await file.json()) as FixtureSession;
}

export async function loadFixtureBytes(name: string): Promise<Uint8Array> {
  const file = Bun.file(join(FIXTURE_DIR, name));
  if (!(await file.exists())) throw new Error(`Fixture file missing: ${name}`);
  return new Uint8Array(await file.arrayBuffer());
}

export async function loadFixtureText(name: string): Promise<string> {
  const file = Bun.file(join(FIXTURE_DIR, name));
  if (!(await file.exists())) throw new Error(`Fixture file missing: ${name}`);
  return file.text();
}

export function fixtureLabel(session: FixtureSession): string {
  return fixtureBadge(session.kind, session.recordedAtIst, session.model ?? undefined);
}

export function pngDataUrl(bytes: Uint8Array, mime = "image/png"): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}
