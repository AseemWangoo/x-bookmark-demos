import { expect, test } from "bun:test";

import { DECOMPOSE_LAYER_NAMES, parseLayerParts, type ModelPart } from "../server/layers.ts";

const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text id="headline">Hi</text></svg>').toString(
  "base64",
);

function parts(): ModelPart[] {
  return [
    { thought: true, inlineData: { mimeType: "image/png", data: "THOUGHT" } },
    { thought: true, text: "planning the split" },
    { inlineData: { mimeType: "image/svg+xml", data: svg } },
    { inlineData: { mimeType: "image/jpeg", data: "BG" } },
    { text: "background is opaque" },
    { inlineData: { mimeType: "image/png", data: "FG1" } },
    { thought: true, inlineData: { mimeType: "image/png", data: "SKIP" } },
    { inlineData: { mimeType: "image/png", data: "FG2" } },
    { inlineData: { mimeType: "image/png", data: "TEXT" } },
  ];
}

test("parser skips thought parts and keeps image z-order", () => {
  const parsed = parseLayerParts(parts(), DECOMPOSE_LAYER_NAMES);
  expect(parsed.images.map((image) => image.dataBase64)).toEqual(["BG", "FG1", "FG2", "TEXT"]);
  expect(parsed.images.map((image) => image.index)).toEqual([0, 1, 2, 3]);
  expect(parsed.images[0]?.mime).toBe("image/jpeg");
  expect(parsed.images[0]?.kind).toBe("background");
  expect(parsed.images[0]?.name).toBe("Inpainted background");
  expect(parsed.images[3]?.kind).toBe("text-raster");
  expect(parsed.images[3]?.name).toBe("Raster text");
  expect(parsed.svgMarkup).toContain("<text id=\"headline\">");
  expect(JSON.stringify(parsed)).not.toContain("THOUGHT");
  expect(JSON.stringify(parsed)).not.toContain("SKIP");
});

test("an SVG part does not shift later layer indexes", () => {
  const parsed = parseLayerParts(
    [
      { inlineData: { mimeType: "image/svg+xml", data: svg } },
      { inlineData: { mimeType: "image/png", data: "ONLY" } },
    ],
    ["Inpainted background"],
  );
  expect(parsed.images).toHaveLength(1);
  expect(parsed.images[0]?.index).toBe(0);
  expect(parsed.images[0]?.kind).toBe("background");
});
