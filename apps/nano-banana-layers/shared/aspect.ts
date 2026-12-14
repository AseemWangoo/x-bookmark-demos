const ASPECTS = [
  ["1:1", 1],
  ["4:5", 4 / 5],
  ["3:4", 3 / 4],
  ["2:3", 2 / 3],
  ["9:16", 9 / 16],
  ["5:4", 5 / 4],
  ["4:3", 4 / 3],
  ["3:2", 3 / 2],
  ["16:9", 16 / 9],
  ["21:9", 21 / 9],
] as const;

export type AspectRatio = (typeof ASPECTS)[number][0];

export function nearestAspectRatio(width: number, height: number): AspectRatio {
  if (width <= 0 || height <= 0) return "1:1";
  const value = width / height;
  let best: AspectRatio = "1:1";
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const [label, ratio] of ASPECTS) {
    const diff = Math.abs(value - ratio);
    if (diff < bestDiff) {
      best = label;
      bestDiff = diff;
    }
  }
  return best;
}
