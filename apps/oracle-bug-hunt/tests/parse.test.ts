import { describe, expect, test } from "bun:test";

import { classifyGapResults, parseGapStream, parseVitestJson } from "../server/parse.ts";

const history = "{ lines: [], couponBps: 0, freeHandlingAtCents: 0 }";

describe("vitest report", () => {
  test("reads the History line from an OracleViolation message", () => {
    const message = [
      'OracleViolation: cart.zero-units violated at checkpoint "quote" (law: zero units).',
      "Law: When the cart has no lines.",
      'Difference: owed {"totalCents":0} but observed {"totalCents":100}',
      `History: ${history}`,
      "Authority: fixture",
      "Known limits: none",
    ].join("\n");
    const rules = parseVitestJson({
      testResults: [
        {
          assertionResults: [
            failed("cart.zero-units", "fixed history: empty", message),
            passed("cart.coupon-once", "random seed: generated"),
            passed("cart.handling-threshold", "random seed: generated"),
          ],
        },
      ],
    });
    const zero = rules.find((rule) => rule.id === "cart.zero-units");
    expect(zero?.status).toBe("fail");
    expect(zero?.smallestInput).toBe(history);
    expect(zero?.difference).toContain("owed");
    expect(rules.filter((rule) => rule.status === "pass")).toHaveLength(2);
  });

  test("prefers a shrunk Counterexample over a fixed History", () => {
    const rules = parseVitestJson({
      testResults: [
        {
          assertionResults: [
            failed(
              "cart.zero-units",
              "fixed history: empty",
              `Difference: owed {"totalCents":0} but observed {"totalCents":100}\nHistory: {"lines":[],"couponBps":0,"freeHandlingAtCents":0}`,
            ),
            failed(
              "cart.zero-units",
              "random seed: generated",
              `Counterexample: [{"lines":[],"couponBps":1,"freeHandlingAtCents":0}]\nShrunk 3 time(s)\nDifference: owed {"totalCents":0} but observed {"totalCents":100}`,
            ),
            passed("cart.coupon-once", "random seed: generated"),
            passed("cart.handling-threshold", "random seed: generated"),
          ],
        },
      ],
    });
    const zero = rules.find((rule) => rule.id === "cart.zero-units");
    expect(zero?.smallestInput).toBe('{"lines":[],"couponBps":1,"freeHandlingAtCents":0}');
    expect(zero?.shrunk).toBe("3");
    expect(zero?.difference).toContain("owed");
  });

  test("prefers the shortest History line", () => {
    const rules = parseVitestJson({
      testResults: [
        {
          assertionResults: [
            failed("cart.zero-units", "fixed history: zero-qty", "History: { lines: [ { qty: 0, unitCents: 250 } ] }\nDifference: bigger"),
            failed("cart.zero-units", "random seed: generated", `Shrunk 4 time(s)\nHistory: ${history}\nDifference: small`),
            passed("cart.coupon-once", "random seed: generated"),
            passed("cart.handling-threshold", "random seed: generated"),
          ],
        },
      ],
    });
    const zero = rules.find((rule) => rule.id === "cart.zero-units");
    expect(zero?.smallestInput).toBe(history);
    expect(zero?.shrunk).toBe("4");
  });
});

describe("gap stream", () => {
  test("parses official killed and gaps counts", () => {
    const stdout = [
      "oracle-gaps: summary abcdef123456: 8 mutants, 5 killed, 2 gaps, 1 unowned (warnings). 1 source files.",
      "oracle-gaps: done completed, 2 gaps, report /tmp/oracle-gaps/summary.md",
    ].join("\n");
    const stream = parseGapStream(stdout, "");
    expect(stream.killed).toBe(5);
    expect(stream.gaps).toBe(2);
    expect(stream.mutants).toBe(8);
    expect(stream.unowned).toBe(1);
    expect(stream.provisional).toBe(false);
    expect(stream.reportPath).toBe("/tmp/oracle-gaps/summary.md");
  });

  test("marks a provisional done line", () => {
    const stdout = [
      "oracle-gaps: note provisional: 3 mutants are blocked by failing laws; the rest are judged.",
      "oracle-gaps: summary abcdef123456: 3 mutants, 0 killed, 3 gaps, 0 unowned (warnings). inputs.",
      "oracle-gaps: done completed, 3 gaps (provisional), report /tmp/report.md",
    ].join("\n");
    const stream = parseGapStream(stdout, "");
    expect(stream.provisional).toBe(true);
    expect(stream.provisionalNote).toContain("blocked");
    const counts = classifyGapResults({
      provisional: true,
      results: [
        { outcome: "blocked" },
        { outcome: "blocked" },
        { outcome: "survived" },
      ],
    });
    expect(counts.gaps).toBe(3);
    expect(counts.killed).toBe(0);
    expect(counts.provisional).toBe(true);
  });
});

function passed(id: string, title: string) {
  return { ancestorTitles: [id], status: "passed", title, failureMessages: null };
}

function failed(id: string, title: string, message: string) {
  return { ancestorTitles: [id], status: "failed", title, failureMessages: [message] };
}
