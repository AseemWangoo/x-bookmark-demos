export type PresetId = "flange" | "bracket" | "spacer" | "enclosure";

export type Preset = {
  id: PresetId;
  title: string;
  description: string;
  pipe: string;
};

/**
 * Hand-checked Sculta-Pipe for sculta-3d@0.4.6.
 * Every script starts with units("mm") and was evaluated with strict: true.
 * tests/presets.test.ts re-runs them on the real WASM engine.
 */
export const PRESETS: readonly Preset[] = [
  {
    id: "flange",
    title: "Flange",
    description: "40 mm flange with 6 bolt holes and 2 mm bevel",
    pipe: `units("mm")
flange = cyl(20, 8, segs=48)
  | bevel(outer_rim, 2)
  | cut(cyl(6, 24))
  | cut(cyl(2.2, 24) | radial(6, r=14, axis=z))
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
`,
  },
  {
    id: "bracket",
    title: "Bracket",
    description: "48 mm L-bracket with four mounting holes and a 1.5 mm bevel",
    pipe: `units("mm")
_base = box(48, 28, 4, z0=0)
  | bevel(vertical, 1.5)
_wall = box(48, 4, 28)
  | bevel(vertical, 1.5)
  | align(y, max, 14)
  | align(z, min, 2)
bracket = _base
  | add(_wall)
  | cut(cyl(2.4, 16), at=[(-14, -4, 2), (14, -4, 2)])
  | cut(cyl(2.4, 16, axis=y), at=[(-14, 14, 20), (14, 14, 20)])
  | mat("anodized_slate", color=(0.35, 0.48, 0.62), metallic=0.85, roughness=0.3)
`,
  },
  {
    id: "spacer",
    title: "Spacer",
    description: "24 mm brass spacer with a 12 mm bore",
    pipe: `units("mm")
spacer = cyl(12, 10, segs=48)
  | cut(cyl(6, 20))
  | bevel(outer_rim, 1)
  | mat("brass", color=(0.82, 0.66, 0.28), metallic=0.88, roughness=0.28)
`,
  },
  {
    id: "enclosure",
    title: "Enclosure",
    description: "60 by 40 by 24 mm enclosure with a 3 mm bevel and 2 mm walls",
    pipe: `units("mm")
enclosure = box(60, 40, 24, z0=0)
  | bevel(vertical, 3, segs=2)
  | shell(2, open_top=true)
  | mat("anodized_teal", color=(0.18, 0.56, 0.60), metallic=0.7, roughness=0.35)
`,
  },
];

export const DEFAULT_PRESET = PRESETS[0];
