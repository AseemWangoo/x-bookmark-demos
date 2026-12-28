import { chromium, type Page } from "playwright";

import {
  CHECKOUT_NAME,
  CONFIRMATION_TEXT,
  DELIVERY_VALUE,
  MUG_NAME,
  SEARCH_QUERY,
  TASK_STEPS,
  TOTE_NAME,
  type TaskStepId,
} from "../../shared/task.ts";
import { emit, requiredEnv } from "./protocol.ts";

const executablePath = requiredEnv("EXECUTABLE_PATH");
const fixtureUrl = requiredEnv("FIXTURE_URL");

const browser = await chromium.launch({
  executablePath,
  headless: true,
});

try {
  const context = await browser.newContext();
  const page = await context.newPage();
  let confirmation = "";
  for (const step of TASK_STEPS) {
    const started = performance.now();
    const output = await runStep(page, step.id);
    emit({
      type: "step",
      id: step.id,
      action: step.action,
      durationMs: performance.now() - started,
      output,
      checkpoint: step.checkpoint,
      isDiff: false,
      changed: true,
    });
    if (step.id === "verify") confirmation = output;
  }
  if (!confirmation.includes(CONFIRMATION_TEXT)) {
    throw new Error(`Confirmation text missing: ${confirmation}`);
  }
  emit({ type: "done", confirmation, laneMode: "playwright" });
} catch (error) {
  emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
} finally {
  await browser.close();
}

async function runStep(page: Page, id: TaskStepId): Promise<string> {
  switch (id) {
    case "open":
      await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" });
      return page.url();
    case "snapshot-home":
    case "snapshot-search":
    case "snapshot-cart":
    case "snapshot-confirm":
      return page.locator("body").ariaSnapshot();
    case "search":
      await page.getByRole("searchbox", { name: "Search" }).fill(SEARCH_QUERY);
      return "";
    case "add-mug":
      await page.getByRole("button", { name: `Add ${MUG_NAME}` }).click();
      return "";
    case "add-tote":
      await page.getByRole("button", { name: `Add ${TOTE_NAME}` }).click();
      return "";
    case "open-cart":
      await page.getByRole("link", { name: "Cart" }).click();
      await page.waitForURL("**/cart.html");
      return "";
    case "checkout":
      await page.getByRole("link", { name: "Checkout" }).click();
      await page.waitForURL("**/checkout.html");
      return "";
    case "fill-name":
      await page.getByRole("textbox", { name: "Name" }).fill(CHECKOUT_NAME);
      return "";
    case "delivery":
      await page.getByRole("combobox", { name: "Delivery" }).selectOption(DELIVERY_VALUE);
      return "";
    case "place-order":
      await page.getByRole("button", { name: "Place order" }).click();
      await page.waitForURL("**/confirm.html**");
      return "";
    case "verify":
      return (await page.locator("#confirm-box").innerText()).trim();
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled step: ${exhaustive}`);
    }
  }
}
