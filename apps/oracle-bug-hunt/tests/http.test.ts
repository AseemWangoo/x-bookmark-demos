import { describe, expect, test } from "bun:test";

import { createApp, modePayload } from "../server/http.ts";

describe("http", () => {
  test("mode reads the vendored package", async () => {
    const mode = modePayload({});
    expect(mode.packageName).toBe("@tanstack/oracles");
    expect(mode.version).toBe("0.0.1");
    expect(mode.license).toBe("MIT");
    expect(mode.vendored).toBe(true);
    expect(mode.demo).toBe(false);
    expect(mode.sample).toBeNull();
    const app = createApp({});
    const response = await app.handle(new Request("http://127.0.0.1/api/mode"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { version: string };
    expect(body.version).toBe("0.0.1");
  });

  test("rejects a run body that is not buggy or fixed", async () => {
    const app = createApp({});
    const response = await app.handle(
      new Request("http://127.0.0.1/api/oracles/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ implementation: "live" }),
      }),
    );
    expect(response.status).toBe(400);
  });

  test("demo flag is DEMO=1", () => {
    expect(modePayload({ DEMO: "1" }).demo).toBe(true);
    expect(modePayload({ GAP_SAMPLE: "4" }).sample).toBe(4);
  });
});
