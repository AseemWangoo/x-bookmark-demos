import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { loadSculta, type ScultaEngine } from "sculta-3d/edge";

import { PRESETS, type Preset } from "../shared/presets.ts";

const wasm = readFileSync(join(import.meta.dir, "../node_modules/sculta-3d/wasm/sculta.wasm"));
const engine: ScultaEngine = await loadSculta(wasm);

describe("preset pipes on sculta-3d@0.4.6", () => {
  for (const preset of PRESETS) {
    test(preset.id, () => {
      expect(preset.pipe.trimStart().startsWith('units("mm")')).toBe(true);
      const session = engine.createSession();
      try {
        const observation = session.eval(preset.pipe, { strict: true });
        expect(observation.ok).toBe(true);
        expect(observation.text).toContain("unit=mm");
        const glb = new Uint8Array(session.exportBytes("glb"));
        expect(new TextDecoder().decode(glb.slice(0, 4))).toBe("glTF");
        expect(glb.byteLength).toBeGreaterThan(1000);
        assertShape(preset, observation.parts[preset.id]);
      } finally {
        session.free();
      }
    });
  }
});

function assertShape(
  preset: Preset,
  part: { watertight: boolean; genus: number; size: [number, number, number] } | undefined,
): void {
  expect(part).toBeDefined();
  if (!part) return;
  expect(part.watertight).toBe(true);
  switch (preset.id) {
    case "flange":
      expect(part.genus).toBe(7);
      expect(part.size[0]).toBeCloseTo(40, 1);
      expect(part.size[1]).toBeCloseTo(40, 1);
      expect(part.size[2]).toBeCloseTo(8, 1);
      return;
    case "bracket":
      expect(part.genus).toBe(4);
      expect(part.size[0]).toBeCloseTo(48, 1);
      expect(part.size[1]).toBeCloseTo(28, 1);
      expect(part.size[2]).toBeCloseTo(30, 1);
      return;
    case "spacer":
      expect(part.genus).toBe(1);
      expect(part.size[0]).toBeCloseTo(24, 1);
      expect(part.size[2]).toBeCloseTo(10, 1);
      return;
    case "enclosure":
      expect(part.size[0]).toBeCloseTo(60, 1);
      expect(part.size[1]).toBeCloseTo(40, 1);
      expect(part.size[2]).toBeCloseTo(24, 1);
      return;
    default: {
      const never: never = preset.id;
      throw new Error(never);
    }
  }
}
