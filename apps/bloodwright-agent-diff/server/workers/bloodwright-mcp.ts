import { join } from "node:path";

import { SessionManager } from "bloodwright-core/session";

import { looksLikeDiff } from "../../shared/diff.ts";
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
import { McpClient } from "./mcp-client.ts";
import { emit, requiredEnv } from "./protocol.ts";

const executablePath = requiredEnv("EXECUTABLE_PATH");
const fixtureUrl = requiredEnv("FIXTURE_URL");
const cliPath = join(import.meta.dir, "..", "..", "vendor", "bloodwright-core", "cli.js");

type Driver = {
  mode: "mcp" | "session";
  open: () => Promise<string>;
  snapshot: (diff: boolean) => Promise<{ text: string; isDiff: boolean; changed: boolean }>;
  click: (target: string) => Promise<string>;
  fill: (target: string, value: string) => Promise<string>;
  select: (target: string, value: string) => Promise<string>;
  wait: (target: string) => Promise<string>;
  text: (target?: string) => Promise<string>;
  close: () => Promise<void>;
};

try {
  const driver = await createDriver();
  await runTask(driver);
  await driver.close();
} catch (error) {
  emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
}

async function createDriver(): Promise<Driver> {
  try {
    return await createMcpDriver();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`MCP path failed (${message}); falling back to SessionManager\n`);
    return createSessionDriver();
  }
}

async function createMcpDriver(): Promise<Driver> {
  const proc = Bun.spawn(["bun", cliPath, "mcp", "--engine", "chromium"], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });
  const client = new McpClient(proc);
  const timeout = setTimeout(() => {
    void client.close();
  }, 15_000);
  try {
    await client.initialize();
  } finally {
    clearTimeout(timeout);
  }
  return {
    mode: "mcp",
    open: () =>
      client.call("browser_open", {
        url: fixtureUrl,
        engine: "chromium",
        executablePath,
        headless: true,
      }),
    snapshot: async (diff) => {
      const text = await client.call("browser_snapshot", { diff });
      const isDiff = diff && looksLikeDiff(text);
      return { text, isDiff, changed: text !== "(no changes)" };
    },
    click: (target) => client.call("browser_click", { target }),
    fill: (target, value) => client.call("browser_fill", { target, value }),
    select: (target, value) => client.call("browser_select", { target, value }),
    wait: (target) => client.call("browser_wait", { target }),
    text: (target) => client.call("browser_text", target ? { target } : {}),
    close: async () => {
      try {
        await client.call("browser_close");
      } catch {
        // Session may already be gone.
      }
      await client.close();
    },
  };
}

function createSessionDriver(): Driver {
  const manager = new SessionManager();
  return {
    mode: "session",
    async open() {
      const page = await manager.open({
        url: fixtureUrl,
        engine: "chromium",
        executablePath,
        headless: true,
      });
      return JSON.stringify(page);
    },
    async snapshot(diff) {
      const result = await manager.snapshot({ diff });
      return { text: result.text, isDiff: result.isDiff, changed: result.changed };
    },
    async click(target) {
      await manager.click({ target });
      return "OK";
    },
    async fill(target, value) {
      await manager.fill({ target, value });
      return "OK";
    },
    async select(target, value) {
      return JSON.stringify(await manager.select({ target, value }));
    },
    async wait(target) {
      await manager.wait({ target });
      return "OK";
    },
    async text(target) {
      return (await manager.text(target ? { target } : {})).text;
    },
    async close() {
      await manager.closeAll();
    },
  };
}

async function runTask(driver: Driver): Promise<void> {
  let confirmation = "";
  for (const step of TASK_STEPS) {
    const started = performance.now();
    const result = await runStep(driver, step.id);
    emit({
      type: "step",
      id: step.id,
      action: step.action,
      durationMs: performance.now() - started,
      output: result.output,
      checkpoint: step.checkpoint,
      isDiff: result.isDiff,
      changed: result.changed,
    });
    if (step.id === "verify") confirmation = result.output;
  }
  if (!confirmation.includes(CONFIRMATION_TEXT)) {
    throw new Error(`Confirmation text missing: ${confirmation}`);
  }
  emit({ type: "done", confirmation, laneMode: driver.mode });
}

async function runStep(
  driver: Driver,
  id: TaskStepId,
): Promise<{ output: string; isDiff: boolean; changed: boolean }> {
  switch (id) {
    case "open":
      return plain(await driver.open());
    case "snapshot-home":
    case "snapshot-search":
    case "snapshot-cart":
    case "snapshot-confirm": {
      const snap = await driver.snapshot(true);
      return { output: snap.text, isDiff: snap.isDiff, changed: snap.changed };
    }
    case "search":
      return plain(await driver.fill("#search", SEARCH_QUERY));
    case "add-mug":
      return plain(await driver.click(`button:has-text("Add ${MUG_NAME}")`));
    case "add-tote":
      return plain(await driver.click(`button:has-text("Add ${TOTE_NAME}")`));
    case "open-cart": {
      const output = await driver.click('a[href="cart.html"]');
      await driver.wait("#cart-list");
      return plain(output);
    }
    case "checkout": {
      const output = await driver.click('a[href="checkout.html"]');
      await driver.wait("#checkout-form");
      return plain(output);
    }
    case "fill-name":
      return plain(await driver.fill("#customer-name", CHECKOUT_NAME));
    case "delivery":
      return plain(await driver.select("#delivery", DELIVERY_VALUE));
    case "place-order": {
      const output = await driver.click('button[type="submit"]');
      await driver.wait("#confirm-box");
      return plain(output);
    }
    case "verify":
      return plain(await driver.text("#confirm-box"));
    default: {
      const exhaustive: never = id;
      throw new Error(`Unhandled step: ${exhaustive}`);
    }
  }
}

function plain(output: string): { output: string; isDiff: boolean; changed: boolean } {
  return { output, isDiff: false, changed: true };
}
