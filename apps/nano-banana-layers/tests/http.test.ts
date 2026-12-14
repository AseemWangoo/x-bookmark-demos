import { expect, test } from "bun:test";

import { createApp } from "../server/http.ts";
import type { DecomposeResponse, StatusPayload } from "../shared/types.ts";
import type { ModelResponse } from "../server/layers.ts";

const SECRET = "super-secret-key-value-xyz";

const liveParts: ModelResponse = {
  candidates: [
    {
      content: {
        parts: [
          { thought: true, inlineData: { mimeType: "image/png", data: "THOUGHTDATA" } },
          { inlineData: { mimeType: "image/jpeg", data: "LIVEBG" } },
          { inlineData: { mimeType: "image/png", data: "LIVEFG" } },
        ],
      },
    },
  ],
};

test("recorded decompose is labeled hand-authored and is not editable text", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/decompose", {
      method: "POST",
      body: JSON.stringify({
        mode: "recorded",
        fixtureId: "studio-poster",
        image: null,
        width: null,
        height: null,
      }),
    }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as DecomposeResponse;
  expect(body.mode).toBe("recorded");
  expect(body.provenance).toBe("recorded fixture (hand-authored)");
  expect(body.model).toBe("gemini-nano-banana-3");
  expect(body.fallback).toBeNull();
  expect(body.layers.length).toBeGreaterThanOrEqual(4);
  expect(body.layers[0]?.kind).toBe("background");
  expect(body.layers[0]?.editableText).toBe(false);
  expect(body.layers.every((layer) => layer.editableText === false)).toBe(true);
  const raster = body.layers.find((layer) => layer.kind === "text-raster");
  expect(raster?.name).toBe("Pixel word");
  expect(body.svg?.provenance).toBe("recorded fixture (hand-authored)");
  expect(body.svg?.texts.map((text) => text.id)).toEqual(["headline", "detail"]);
  expect(body.claims.every((claim) => claim.label === "publisher claim")).toBe(true);
  expect(body.layers[0]?.dataUrl.startsWith("data:image/png;base64,")).toBe(true);
});

test("recorded mode without a fixture is refused", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/decompose", {
      method: "POST",
      body: JSON.stringify({ mode: "recorded", fixtureId: null, image: null, width: null, height: null }),
    }),
  );
  expect(response.status).toBe(422);
});

test("a failed live call falls back to the recorded fixture", async () => {
  const app = createApp({
    env: { GEMINI_API_KEY: SECRET },
    gemini: {
      generateContent: () => Promise.reject(new Error(`upstream rejected ${SECRET}`)),
    },
  });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/decompose", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        fixtureId: "studio-poster",
        image: { mimeType: "image/png", dataBase64: "aaaa" },
        width: 720,
        height: 960,
      }),
    }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as DecomposeResponse;
  const text = JSON.stringify(body);
  expect(body.mode).toBe("recorded");
  expect(body.provenance).toBe("recorded fixture (hand-authored)");
  expect(body.fallback?.notice.toLowerCase()).toContain("recorded");
  expect(body.fallback?.notice).toContain("hand-authored");
  expect(text).not.toContain(SECRET);
  expect(body.layers[0]?.kind).toBe("background");
});

test("live mode without a key falls back and does not echo the env var value", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/decompose", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        fixtureId: null,
        image: { mimeType: "image/png", dataBase64: "aaaa" },
        width: 32,
        height: 32,
      }),
    }),
  );
  const body = (await response.json()) as DecomposeResponse;
  expect(body.mode).toBe("recorded");
  expect(body.provenance).toBe("recorded fixture (hand-authored)");
  expect(body.fallback?.notice.toLowerCase()).toContain("recorded");
  expect(body.fixtureId).toBe("studio-poster");
});

test("a successful live call keeps non-thought layers in order", async () => {
  const app = createApp({
    env: { GEMINI_API_KEY: SECRET },
    gemini: {
      generateContent: () => Promise.resolve(liveParts),
    },
  });
  const response = await app.handle(
    new Request("http://127.0.0.1/api/decompose", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        fixtureId: null,
        image: { mimeType: "image/png", dataBase64: "aaaa" },
        width: 720,
        height: 960,
      }),
    }),
  );
  const body = (await response.json()) as DecomposeResponse;
  const text = JSON.stringify(body);
  expect(body.mode).toBe("live");
  expect(body.provenance).toBe("live Nano Banana 3");
  expect(body.fallback).toBeNull();
  expect(body.aspectRatio).toBe("3:4");
  expect(body.layers.map((layer) => layer.dataUrl)).toEqual([
    "data:image/jpeg;base64,LIVEBG",
    "data:image/png;base64,LIVEFG",
  ]);
  expect(body.layers[0]?.kind).toBe("background");
  expect(text).not.toContain("THOUGHTDATA");
  expect(text).not.toContain(SECRET);
});

test("status and error bodies never include the server key", async () => {
  const app = createApp({
    env: { GEMINI_API_KEY: SECRET },
    gemini: {
      generateContent: () => Promise.reject(new Error(SECRET)),
    },
  });
  const status = await app.handle(new Request("http://127.0.0.1/api/status"));
  const statusBody = (await status.json()) as StatusPayload;
  expect(statusBody.defaultMode).toBe("recorded");
  expect(statusBody.modeLabel).toBe("recorded");
  expect(statusBody.liveAvailable).toBe(true);
  expect(JSON.stringify(statusBody)).not.toContain(SECRET);

  const recolor = await app.handle(
    new Request("http://127.0.0.1/api/recolor", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        hex: "#1B4F9C",
        mimeType: "image/png",
        dataBase64: "aaaa",
        kind: "foreground",
        width: 32,
        height: 32,
        fixtureId: null,
      }),
    }),
  );
  const recolorText = await recolor.text();
  expect(recolorText).not.toContain(SECRET);
  expect(recolorText.toLowerCase()).toContain("recorded");
  expect(recolorText).toContain("local tint");

  const svg = await app.handle(
    new Request("http://127.0.0.1/api/svg", {
      method: "POST",
      body: JSON.stringify({
        mode: "live",
        fixtureId: "product-tile",
        image: { mimeType: "image/png", dataBase64: "aaaa" },
        width: 640,
        height: 640,
      }),
    }),
  );
  const svgText = await svg.text();
  expect(svgText).not.toContain(SECRET);
  expect(svgText).toContain("recorded fixture (hand-authored)");
});

test("fixture paths cannot escape the fixtures directory", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(new Request("http://127.0.0.1/fixtures/../package.json"));
  expect(response.status).toBe(404);
});
