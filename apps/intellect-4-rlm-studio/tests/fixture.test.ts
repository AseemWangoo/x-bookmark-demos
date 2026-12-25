import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { DEMO_BUDGET_TOKENS } from "../shared/limits.ts";
import { REPLAY_LABEL } from "../shared/labels.ts";
import { replayFixture } from "../shared/replay.ts";
import { assertReplayLabels, eventsInReplayOrder, fixtureItems, parseFixture } from "../shared/trace.ts";

const fixtureDir = join(import.meta.dir, "..", "fixtures");

function load(name: string) {
  return parseFixture(JSON.parse(readFileSync(join(fixtureDir, name), "utf8")) as unknown);
}

describe("fixture schema and replay order", () => {
  test("every preset fixture matches the schema", () => {
    const files = readdirSync(fixtureDir).filter((name) => name.endsWith(".json"));
    expect(files.sort()).toEqual([
      "cross-document-synthesis.json",
      "parallel-code-triage.json",
      "structured-data-audit.json",
    ]);
    for (const file of files) {
      const fixture = load(file);
      expect(fixture.source).toBe("replay");
      expect(fixture.label).toBe(REPLAY_LABEL);
      expect(fixture.events.length).toBeGreaterThan(5);
    }
  });

  test("replay plays events in timestamp order", () => {
    const fixture = load("parallel-code-triage.json");
    const order = eventsInReplayOrder(fixture);
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i]!.t).toBeGreaterThanOrEqual(order[i - 1]!.t);
    }
    const played = replayFixture(fixture, DEMO_BUDGET_TOKENS);
    expect(played.order.map((event) => event.type)).toEqual(order.map((event) => event.type));
    expect(played.view.applied).toBe(order.length);
    expect(played.view.finalAnswer?.label).toBe(REPLAY_LABEL);
  });
});

describe("replay labels", () => {
  test("every trace, kernel step, variable, compaction, and sub-agent node is labeled hand-authored", () => {
    for (const file of readdirSync(fixtureDir).filter((name) => name.endsWith(".json"))) {
      const fixture = load(file);
      assertReplayLabels(fixture);
      const items = fixtureItems(fixture);
      expect(items.some((item) => item.kind === "kernel_step")).toBe(true);
      expect(items.some((item) => item.kind === "variable")).toBe(true);
      expect(items.some((item) => item.kind === "compaction_event")).toBe(true);
      expect(items.some((item) => item.kind === "subagent_node")).toBe(true);
      for (const item of items) {
        expect(item.label).toBe(REPLAY_LABEL);
      }
    }
  });
});
