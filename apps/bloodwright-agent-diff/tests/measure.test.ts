import { describe, expect, test } from "bun:test";

import {
  collectProcessTree,
  median,
  parsePssKb,
  parseRssKb,
  parseStat,
  peakSample,
} from "../shared/memory.ts";
import { measureOutput, o200kTokens, utf8Bytes } from "../shared/tokens.ts";

describe("token and byte counting", () => {
  test("counts UTF-8 bytes and o200k_base tokens on fixed strings", () => {
    expect(utf8Bytes("mug")).toBe(3);
    expect(utf8Bytes("セラミック")).toBe(15);
    expect(o200kTokens("")).toBe(0);
    expect(o200kTokens("hello")).toBeGreaterThan(0);
    const measured = measureOutput('- textbox "Search" [ref=e3]');
    expect(measured.bytes).toBe(utf8Bytes('- textbox "Search" [ref=e3]'));
    expect(measured.tokens).toBe(o200kTokens('- textbox "Search" [ref=e3]'));
    expect(measureOutput("hello hello").tokens).toBe(o200kTokens("hello hello"));
  });
});

describe("PSS parsing and process trees", () => {
  test("parses Pss and Rss from smaps_rollup text", () => {
    const rollup = ["Rss:                2048 kB", "Pss:                1536 kB", "Pss_Dirty:           12 kB"].join(
      "\n",
    );
    expect(parsePssKb(rollup)).toBe(1536);
    expect(parseRssKb(rollup)).toBe(2048);
    expect(parsePssKb("Rss: 10 kB\n")).toBeNull();
  });

  test("parses pid and ppid from /proc stat lines", () => {
    expect(parseStat("42 (chrome helper) S 7 42 42 0")).toEqual({ pid: 42, ppid: 7 });
    expect(parseStat("not a stat")).toBeNull();
  });

  test("collects descendants and marker matches, including reparented processes", () => {
    const procs = [
      { pid: 10, ppid: 1, cmdline: "bun worker" },
      { pid: 11, ppid: 10, cmdline: "bun mcp" },
      { pid: 12, ppid: 1, cmdline: "/usr/bin/google-chrome --user-data-dir=/tmp/bw-lane-bloodwright-abc" },
      { pid: 13, ppid: 12, cmdline: "chrome --type=renderer" },
      { pid: 99, ppid: 1, cmdline: "unrelated" },
    ];
    expect(collectProcessTree(10, procs, "/tmp/bw-lane-bloodwright-abc")).toEqual([10, 11, 12, 13]);
  });

  test("peak is the largest sample and median handles odd and even counts", () => {
    expect(peakSample([])).toBeNull();
    expect(peakSample([10, 40, 25])).toBe(40);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
