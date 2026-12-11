export const MAX_FRAMES = 4;
export const MAX_CLIP_SECONDS = 20;

/** Sample inside the clip so a seek never lands on the exact end. */
export function frameTimestamps(durationSec: number, count = MAX_FRAMES): number[] {
  const n = Math.min(6, Math.max(1, Math.floor(count)));
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [0];
  const span = Math.min(durationSec, MAX_CLIP_SECONDS);
  return Array.from({ length: n }, (_, index) => {
    const at = (span * (index + 1)) / (n + 1);
    return Math.round(at * 1000) / 1000;
  });
}
