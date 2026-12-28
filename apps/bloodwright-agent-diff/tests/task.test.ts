import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { TASK_STEPS, checkpointIds, taskStepIds } from "../shared/task.ts";

const root = join(import.meta.dir, "..");

test("both lanes share the same scripted task steps", () => {
  const bloodwright = readFileSync(join(root, "server/workers/bloodwright-mcp.ts"), "utf8");
  const playwright = readFileSync(join(root, "server/workers/playwright.ts"), "utf8");
  expect(bloodwright).toContain("TASK_STEPS");
  expect(playwright).toContain("TASK_STEPS");
  expect(taskStepIds()).toEqual(TASK_STEPS.map((step) => step.id));
  expect(checkpointIds()).toEqual([
    "snapshot-home",
    "snapshot-search",
    "snapshot-cart",
    "snapshot-confirm",
  ]);
  for (const step of TASK_STEPS) {
    expect(bloodwright).toContain(`case "${step.id}"`);
    expect(playwright).toContain(`case "${step.id}"`);
  }
});

test("fixture site files exist", () => {
  for (const file of [
    "fixture/shop/index.html",
    "fixture/shop/cart.html",
    "fixture/shop/checkout.html",
    "fixture/shop/confirm.html",
    "fixture/shop/shop.js",
    "fixture/shop/styles.css",
    "fixture/LICENSES.md",
  ]) {
    expect(existsSync(join(root, file))).toBe(true);
  }
  const home = readFileSync(join(root, "fixture/shop/index.html"), "utf8");
  expect(home).toContain("Corner shop");
  expect(home).toContain('id="search"');
});
