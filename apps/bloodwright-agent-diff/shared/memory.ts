export type ProcRecord = {
  pid: number;
  ppid: number;
  cmdline: string;
};

export function parsePssKb(smapsRollup: string): number | null {
  const match = /^Pss:\s+(\d+)\s+kB/m.exec(smapsRollup);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function parseRssKb(smapsRollup: string): number | null {
  const match = /^Rss:\s+(\d+)\s+kB/m.exec(smapsRollup);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function parseStat(stat: string): { pid: number; ppid: number } | null {
  const open = stat.indexOf("(");
  const close = stat.lastIndexOf(")");
  if (open <= 0 || close <= open) return null;
  const pid = Number(stat.slice(0, open).trim());
  const rest = stat.slice(close + 1).trim().split(/\s+/);
  const ppid = Number(rest[1]);
  if (!Number.isInteger(pid) || !Number.isInteger(ppid)) return null;
  return { pid, ppid };
}

export function collectProcessTree(
  rootPid: number,
  procs: readonly ProcRecord[],
  marker?: string,
): number[] {
  const byParent = new Map<number, number[]>();
  for (const proc of procs) {
    const list = byParent.get(proc.ppid) ?? [];
    list.push(proc.pid);
    byParent.set(proc.ppid, list);
  }

  const seen = new Set<number>();
  const stack = [rootPid];
  while (stack.length > 0) {
    const pid = stack.pop()!;
    if (seen.has(pid)) continue;
    seen.add(pid);
    for (const child of byParent.get(pid) ?? []) stack.push(child);
  }

  if (marker) {
    for (const proc of procs) {
      if (proc.cmdline.includes(marker)) seen.add(proc.pid);
    }
    let grew = true;
    while (grew) {
      grew = false;
      for (const proc of procs) {
        if (seen.has(proc.ppid) && !seen.has(proc.pid)) {
          seen.add(proc.pid);
          grew = true;
        }
      }
    }
  }

  return [...seen].sort((a, b) => a - b);
}

export function peakSample(samples: readonly number[]): number | null {
  if (samples.length === 0) return null;
  return Math.max(...samples);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("median of empty list");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}
