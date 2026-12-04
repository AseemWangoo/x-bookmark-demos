export const VITEST_TIMEOUT_MS = 60_000;
export const GAPS_TIMEOUT_MS = 180_000;

export function gapSample(env: NodeJS.ProcessEnv): number | null {
  const raw = env.GAP_SAMPLE;
  if (raw === undefined || raw === "") return null;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(`GAP_SAMPLE must be a positive integer, received "${raw}".`);
  }
  return Number(raw);
}
