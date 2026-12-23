export const THME_MIN = 0;
export const THME_MAX = 6;
export const DPTH_MIN = 0;
export const DPTH_MAX = 100;
export const THME_DEFAULT = 1;
export const DPTH_DEFAULT = 100;

export const THEME_PRESETS = [
  { value: 0, label: "Off" },
  { value: 1, label: "Vercel" },
  { value: 2, label: "Dracula" },
  { value: 3, label: "One Dark" },
  { value: 4, label: "Monokai" },
  { value: 5, label: "Tokyo Night" },
  { value: 6, label: "Mono" },
] as const;

export type FontFile = "blend" | "standard";
export type Palette = "light" | "dark" | "custom";

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampThme(value: number): number {
  return clamp(value, THME_MIN, THME_MAX);
}

export function clampDpth(value: number): number {
  return Math.round(clamp(value, DPTH_MIN, DPTH_MAX));
}

export function isFractionalThme(value: number): boolean {
  const clamped = clampThme(value);
  return Math.abs(clamped - Math.round(clamped)) > 1e-9;
}

export function nearestPreset(value: number): number {
  return Math.round(clampThme(value));
}

export function themeStep(fontFile: FontFile): number {
  switch (fontFile) {
    case "blend":
      return 0.1;
    case "standard":
      return 1;
    default: {
      const exhaustive: never = fontFile;
      return exhaustive;
    }
  }
}

export function roundThme(value: number, fontFile: FontFile): number {
  const clamped = clampThme(value);
  const step = themeStep(fontFile);
  const rounded = Math.round(clamped / step) * step;
  return Number(rounded.toFixed(step < 1 ? 1 : 0));
}

export function formatAxis(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(1)));
}

export function snappingNote(thme: number, fontFile: FontFile): string | null {
  if (fontFile !== "standard") return null;
  if (!isFractionalThme(thme)) return null;
  return "The standard WOFF2 snaps to the nearest preset. Blend is needed for fractional themes.";
}

export function themeLabel(value: number): string {
  const preset = THEME_PRESETS.find((item) => item.value === nearestPreset(value) && !isFractionalThme(value));
  if (preset) return preset.label;
  return `THME ${formatAxis(clampThme(value))}`;
}
