import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { fixtureFileSchema, type FixtureFile } from "../shared/schema.ts";

export function fixturesDir(): string {
  return join(import.meta.dir, "../fixtures");
}

export function loadFixtures(dir = join(fixturesDir(), "drafts")): FixtureFile[] {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  return files.map((name) => {
    const parsed = fixtureFileSchema.parse(JSON.parse(readFileSync(join(dir, name), "utf8")));
    if (!parsed.meter.counter.toLowerCase().includes("recorded")) {
      throw new Error(`${name} meter must be labeled recorded`);
    }
    return parsed;
  });
}

export function fixtureById(fixtures: FixtureFile[], id: string | null): FixtureFile | undefined {
  if (!id) return undefined;
  return fixtures.find((fixture) => fixture.id === id);
}
