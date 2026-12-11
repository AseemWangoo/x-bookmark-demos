import { PRESETS, type Preset, type PresetId } from "./presets.ts";

export type Match =
  | { kind: "preset"; preset: Preset }
  | { kind: "ambiguous"; titles: string[] }
  | { kind: "unknown" };

const ANCHORS: Record<PresetId, readonly (readonly string[])[]> = {
  flange: [["flange"], ["bolt", "hole"], ["bevel"]],
  bracket: [["bracket"]],
  spacer: [["spacer"]],
  enclosure: [["enclosure"]],
};

const SIMILAR_ENOUGH = 0.72;

export function matchDescription(input: string): Match {
  const normalized = normalize(input);
  if (!normalized) return { kind: "unknown" };

  const ranked = PRESETS.map((preset) => ({ preset, score: scorePreset(preset, normalized) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  if (!top) return { kind: "unknown" };
  const second = ranked[1];
  if (second && top.score < 100 && top.score - second.score < 8) {
    return { kind: "ambiguous", titles: ranked.map((row) => row.preset.title) };
  }
  return { kind: "preset", preset: top.preset };
}

function scorePreset(preset: Preset, normalized: string): number {
  const canonical = normalize(preset.description);
  if (normalized === canonical) return 100;
  const tokens = normalized.split(" ");
  const groups = ANCHORS[preset.id];
  const groupsHit = groups.every((group) => group.some((anchor) => tokenHits(tokens, anchor)));
  const similar = ratio(normalized, canonical);
  if (groupsHit) return 80 + similar * 10;
  if (similar >= SIMILAR_ENOUGH) return 70 + similar * 10;
  return 0;
}

export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/\bsix\b/g, "6")
    .replace(/\bfour\b/g, "4")
    .replace(/\btwo\b/g, "2")
    .replace(/\bmillimet(?:er|re)s?\b/g, "mm")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenHits(tokens: string[], anchor: string): boolean {
  return tokens.some((token) => {
    if (token === anchor || token.startsWith(anchor)) return true;
    return anchor.length >= 5 && token.length >= 4 && levenshtein(token, anchor) <= 1;
  });
}

function ratio(a: string, b: string): number {
  const denom = Math.max(a.length, b.length, 1);
  return 1 - levenshtein(a, b) / denom;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const prev = new Array<number>(b.length + 1);
  const next = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    next[0] = i;
    const left = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = left === b.charCodeAt(j - 1) ? 0 : 1;
      const del = (prev[j] ?? 0) + 1;
      const ins = (next[j - 1] ?? 0) + 1;
      const sub = (prev[j - 1] ?? 0) + cost;
      next[j] = Math.min(del, ins, sub);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = next[j] ?? 0;
  }
  return prev[b.length] ?? 0;
}
