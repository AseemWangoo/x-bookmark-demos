import { expect, test } from "bun:test";

import { readLive } from "../server/env.ts";
import { createApp } from "../server/http.ts";
import { PIPE_INSTRUCTIONS } from "../server/prompt.ts";

test("mode hides the key and reports the pin", async () => {
  const app = createApp({
    live: false,
    model: "openai/gpt-6-astra",
    complete: async () => "units(\"mm\")\n",
  });
  const response = await app.handle(new Request("http://127.0.0.1/api/mode"));
  const body = (await response.json()) as {
    live: boolean;
    model: string;
    engine: string;
    license: string;
  };
  expect(body).toEqual({
    live: false,
    model: "openai/gpt-6-astra",
    engine: "sculta-3d@0.4.6",
    license: "GPL-3.0-or-later",
  });
});

test("live pipe is refused without a key", async () => {
  const app = createApp({
    live: false,
    model: "openai/gpt-6-astra",
    complete: async () => {
      throw new Error("should not run");
    },
  });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/pipe", {
      method: "POST",
      body: JSON.stringify({ description: "40 mm flange" }),
    }),
  );
  expect(response.status).toBe(503);
  const body = (await response.json()) as { error: string };
  expect(body.error).toContain("AI_GATEWAY_API_KEY");
});

test("live pipe returns the client script", async () => {
  const app = createApp({
    live: true,
    model: "openai/gpt-6-astra",
    complete: async (description) => `units("mm")\npart = box(1, 1, 1)\n# ${description}`,
  });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/pipe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ description: "a cube" }),
    }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { pipe: string };
  expect(body.pipe.startsWith('units("mm")')).toBe(true);
});

test("readLive is off until a key is set", () => {
  expect(readLive({}).live).toBe(false);
  expect(readLive({ AI_GATEWAY_API_KEY: "  " }).live).toBe(false);
  expect(readLive({ AI_GATEWAY_API_KEY: "test", AI_GATEWAY_MODEL: "custom/model" })).toEqual({
    live: true,
    model: "custom/model",
  });
});

test("the pipe prompt does not call Sculta MIT", () => {
  expect(PIPE_INSTRUCTIONS).toContain('units("mm")');
  expect(PIPE_INSTRUCTIONS.toLowerCase().includes("mit")).toBe(false);
});
