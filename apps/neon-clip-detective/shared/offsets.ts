export function formatOffset(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new Error("Offset must be a non-negative number of seconds.");
  }
  const rounded = Math.round(seconds * 1000) / 1000;
  return `${rounded}s`;
}

export function offsetPair(start: number, end: number): { start_offset: string; end_offset: string } {
  const start_offset = formatOffset(start);
  const end_offset = formatOffset(end);
  if (end <= start) {
    throw new Error("end_offset must be greater than start_offset.");
  }
  return { start_offset, end_offset };
}
