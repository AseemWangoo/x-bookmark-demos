import { readdir, readFile } from "node:fs/promises";

import {
  collectProcessTree,
  parsePssKb,
  parseRssKb,
  parseStat,
  type ProcRecord,
} from "../shared/memory.ts";

export async function procAvailable(): Promise<boolean> {
  try {
    await readFile("/proc/self/smaps_rollup", "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function listProcRecords(): Promise<ProcRecord[]> {
  const entries = await readdir("/proc");
  const records: ProcRecord[] = [];
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    try {
      const stat = await readFile(`/proc/${pid}/stat`, "utf8");
      const parsed = parseStat(stat);
      if (!parsed) continue;
      const raw = await readFile(`/proc/${pid}/cmdline`);
      const cmdline = raw.toString("utf8").replaceAll("\0", " ").trim();
      records.push({ pid: parsed.pid, ppid: parsed.ppid, cmdline });
    } catch {
      // Process exited between listing and reading.
    }
  }
  return records;
}

export async function sampleTreeMemory(
  rootPid: number,
  marker: string,
): Promise<{ pssKb: number | null; rssKb: number | null }> {
  const procs = await listProcRecords();
  const pids = collectProcessTree(rootPid, procs, marker);
  let pss = 0;
  let rss = 0;
  let pssOk = false;
  let rssOk = false;
  for (const pid of pids) {
    try {
      const rollup = await readFile(`/proc/${pid}/smaps_rollup`, "utf8");
      const pssKb = parsePssKb(rollup);
      const rssKb = parseRssKb(rollup);
      if (pssKb !== null) {
        pss += pssKb;
        pssOk = true;
      }
      if (rssKb !== null) {
        rss += rssKb;
        rssOk = true;
      }
    } catch {
      // Process exited.
    }
  }
  return {
    pssKb: pssOk ? pss : null,
    rssKb: rssOk ? rss : null,
  };
}
