import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

import { readKnownCost } from "../server/gateway.ts";
import { runDesk } from "../server/loop.ts";
import { freehandPromptWords } from "../server/prompt.ts";
import type { DeskEvent, Harness } from "../shared/types.ts";

async function collect(harness: Harness): Promise<DeskEvent[]> {
  const events: DeskEvent[] = [];
  await runDesk({
    harness,
    mode: "recorded",
    env: { apiKey: "should-not-be-used", model: "openai/gpt-6-astra", demo: false },
    paceMs: 0,
    emit: (event) => {
      events.push(event);
    },
  });
  return events;
}

describe("recorded desk", () => {
  test("the adapted prompt stays near 200 words and credits Microsoft", () => {
    const words = freehandPromptWords();
    expect(words).toBeGreaterThanOrEqual(170);
    expect(words).toBeLessThanOrEqual(240);
    const source = readFileSync(new URL("../server/prompt.ts", import.meta.url), "utf8");
    expect(source).toContain("Copyright (c) Microsoft Corporation.");
    expect(source).toContain("Permission is hereby granted");
    expect(source).not.toContain("nohup CMD");
    expect(source).not.toContain("+5.1");
    expect(source).not.toContain("49%");
  });

  test("cost stays unknown unless a gateway usage field is numeric", () => {
    expect(readKnownCost(undefined, undefined)).toBeNull();
    expect(readKnownCost({ totalTokens: 10 }, { gateway: { generationId: "gen_1" } })).toBeNull();
    expect(readKnownCost({ totalCost: 0.02 }, null)).toBe(0.02);
    expect(readKnownCost(null, { gateway: { marketCost: 0.1 } })).toBe(0.1);
  });

  test("freehand playback prunes and the heavy preset only grows", async () => {
    const freehand = await collect("freehand");
    const heavy = await collect("heavy");
    const freehandShrinks = freehand.filter((event) => event.type === "transcript" && event.shrunk);
    const heavyShrinks = heavy.filter((event) => event.type === "transcript" && event.shrunk);
    expect(freehandShrinks.length).toBeGreaterThan(0);
    expect(freehandShrinks[0]?.type === "transcript" ? freehandShrinks[0].note : "").toContain("loaded your edited transcript");
    expect(heavyShrinks).toHaveLength(0);

    const freehandCounts = freehand.flatMap((event) => (event.type === "transcript" ? [event.count] : []));
    const heavyCounts = heavy.flatMap((event) => (event.type === "transcript" ? [event.count] : []));
    const freehandFinal = freehandCounts.at(-1) ?? 0;
    const heavyFinal = heavyCounts.at(-1) ?? 0;
    expect(freehandFinal).toBeLessThan(Math.max(...freehandCounts));
    expect(heavyFinal).toBe(Math.max(...heavyCounts));
    expect(heavyFinal).toBeGreaterThan(freehandFinal);

    const freehandDone = freehand.find((event) => event.type === "done");
    const heavyDone = heavy.find((event) => event.type === "done");
    expect(freehandDone).toEqual({ type: "done", passed: true, error: null });
    expect(heavyDone).toEqual({ type: "done", passed: true, error: null });

    const descriptions = freehand.flatMap((event) => (event.type === "description" ? [event.description] : []));
    expect(descriptions).toContain("Run the fare tests");
    expect(descriptions).toContain("Drop the earlier file dumps from the transcript");
    for (const line of descriptions) {
      expect(line.includes("bun ")).toBe(false);
      expect(line.includes("-e")).toBe(false);
    }

    const meters = freehand.flatMap((event) => (event.type === "meter" ? [event.meter] : []));
    expect(meters.every((meter) => meter.recorded)).toBe(true);
    expect(meters.every((meter) => meter.costKnown === false)).toBe(true);
    const contexts = meters.map((meter) => meter.contextTokens);
    expect(Math.min(...contexts)).toBeLessThan(Math.max(...contexts));

    const blob = JSON.stringify(freehand);
    expect(blob).not.toContain("should-not-be-used");
    expect(blob).not.toContain("+5.1");
    expect(blob).not.toContain("49%");
  });
});
