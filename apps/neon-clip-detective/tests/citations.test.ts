import { describe, expect, test } from "bun:test";

import { normalizeQuestion, parseCitations, segmentAnswer } from "../shared/citations.ts";
import { formatOffset, offsetPair } from "../shared/offsets.ts";
import { readThinkingLevel } from "../server/env.ts";

describe("citations", () => {
  test("links clock times, second suffixes, and pages that the answer actually contains", () => {
    const text = "The speaker mentions pricing at 0:04, in the 4.0s–8.5s slice. The chart is on page 2.";
    const citations = parseCitations(text);
    expect(citations.map((item) => item.label)).toEqual(["0:04", "4.0s", "8.5s", "page 2"]);
    const clock = citations[0];
    expect(clock?.kind).toBe("time");
    if (clock?.kind === "time") expect(clock.seconds).toBe(4);
    const page = citations[3];
    expect(page?.kind).toBe("page");
    if (page?.kind === "page") expect(page.page).toBe(2);
    const segments = segmentAnswer(text, citations);
    expect(segments.some((segment) => segment.type === "citation" && segment.citation.label === "0:04")).toBe(true);
  });

  test("does not invent a page or a time", () => {
    expect(parseCitations("No timing is mentioned in this note.")).toEqual([]);
    expect(parseCitations("See the homepage 3 notes.")).toEqual([]);
    expect(parseCitations("page 0 is not a page")).toEqual([]);
  });

  test("reads 1:02 as 62 seconds", () => {
    const [citation] = parseCitations("Look at 1:02.");
    expect(citation?.kind).toBe("time");
    if (citation?.kind === "time") expect(citation.seconds).toBe(62);
  });

  test("normalizes fixture questions", () => {
    expect(normalizeQuestion("  When   does the speaker mention pricing? ")).toBe("when does the speaker mention pricing?");
  });
});

describe("offsets", () => {
  test("formats seconds with an s suffix", () => {
    expect(formatOffset(4)).toBe("4s");
    expect(formatOffset(12.5)).toBe("12.5s");
    expect(formatOffset(0)).toBe("0s");
    expect(offsetPair(4, 8.5)).toEqual({ start_offset: "4s", end_offset: "8.5s" });
  });

  test("rejects a negative offset and an inverted range", () => {
    expect(() => formatOffset(-1)).toThrow();
    expect(() => offsetPair(8, 4)).toThrow(/end_offset/);
    expect(() => offsetPair(4, 4)).toThrow(/end_offset/);
  });
});

describe("thinking level", () => {
  test("defaults to high and does not accept xhigh", () => {
    expect(readThinkingLevel({})).toBe("high");
    expect(readThinkingLevel({ THINKING_LEVEL: "xhigh" })).toBe("high");
    expect(readThinkingLevel({ THINKING_LEVEL: "low" })).toBe("low");
    expect(readThinkingLevel({ THINKING_LEVEL: "medium" })).toBe("medium");
  });
});
