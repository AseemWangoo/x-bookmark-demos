import { describe, expect, test } from "bun:test";

import { frameTimestamps } from "../shared/frames.ts";
import { formatIssue, parseIssueText } from "../shared/issue.ts";

describe("parseIssueText", () => {
  test("reads a fenced JSON object and normalizes labels", () => {
    const raw = "```json\n" + JSON.stringify({
      title: "Button overlaps total",
      steps: ["Open checkout"],
      expected: "Total visible",
      actual: "Pay $0.00",
      labels: ["Bug", "UI / Checkout"],
    }) + "\n```";
    const parsed = parseIssueText(raw);
    expect(parsed.parsed).toBe(true);
    expect(parsed.draft.title).toBe("Button overlaps total");
    expect(parsed.draft.labels).toEqual(["bug", "ui-checkout"]);
  });

  test("keeps unparsed model text in the draft instead of inventing a bug", () => {
    const parsed = parseIssueText("not json at all");
    expect(parsed.parsed).toBe(false);
    expect(parsed.draft.actual).toBe("not json at all");
    expect(formatIssue(parsed.draft)).toContain("Not posted to GitHub");
  });
});

describe("frameTimestamps", () => {
  test("samples inside the clip and stays off the exact end", () => {
    const stamps = frameTimestamps(2, 4);
    expect(stamps).toHaveLength(4);
    expect(stamps[0]).toBeGreaterThan(0);
    expect(stamps[stamps.length - 1]).toBeLessThan(2);
    expect(stamps).toEqual([...stamps].sort((a, b) => a - b));
  });

  test("a bad duration yields a single zero seek", () => {
    expect(frameTimestamps(Number.NaN, 4)).toEqual([0]);
    expect(frameTimestamps(0, 4)).toEqual([0]);
  });
});
