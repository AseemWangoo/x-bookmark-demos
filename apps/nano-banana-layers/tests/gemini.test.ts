import { Background, ImageTask, Modality, ThinkingLevel } from "@google/genai";
import { expect, test } from "bun:test";

import { nearestAspectRatio } from "../shared/aspect.ts";
import { LIVE_TIMEOUT_MS } from "../shared/types.ts";
import { decomposeRequest, geminiClientOptions, recolorRequest, svgLayerRequest } from "../server/gemini.ts";

test("decompose request matches the Nano Banana 3 generateContent shape", () => {
  const request = decomposeRequest({
    mimeType: "image/png",
    dataBase64: "aaaa",
    aspectRatio: "3:4",
  });
  expect(String(Modality.TEXT)).toBe("TEXT");
  expect(String(Modality.IMAGE)).toBe("IMAGE");
  expect(String(ThinkingLevel.HIGH)).toBe("HIGH");
  expect(String(Background.AUTO)).toBe("AUTO");
  expect(request.model).toBe("gemini-nano-banana-3");
  expect(request.config.responseModalities).toEqual([Modality.TEXT, Modality.IMAGE]);
  expect(request.config.thinkingConfig.thinkingLevel).toBe(ThinkingLevel.HIGH);
  expect(request.config.imageConfig.background).toBe(Background.AUTO);
  expect(request.config.imageConfig.aspectRatio).toBe("3:4");
  expect(request.config.imageConfig.imageSize).toBe("2K");
  expect(request.config.imageConfig.task).toBeUndefined();
  expect(request.config.httpOptions.timeout).toBeGreaterThanOrEqual(300_000);
  expect(request.config.httpOptions.timeout).toBe(LIVE_TIMEOUT_MS);
  expect(LIVE_TIMEOUT_MS).toBeGreaterThanOrEqual(300_000);
  const client = geminiClientOptions("not-sent");
  expect(client.httpOptions.apiVersion).toBe("v1beta");
  expect(client.httpOptions.timeout).toBeGreaterThanOrEqual(300_000);
});

test("SVG layering sets task SVG_LAYERING and recolour puts the hex in the prompt", () => {
  expect(String(ImageTask.SVG_LAYERING)).toBe("SVG_LAYERING");
  const svg = svgLayerRequest({ mimeType: "image/png", dataBase64: "aaaa", aspectRatio: "1:1" });
  expect(svg.config.imageConfig.task).toBe(ImageTask.SVG_LAYERING);
  expect(svg.config.responseModalities).toEqual([Modality.TEXT, Modality.IMAGE]);
  const recolor = recolorRequest({
    mimeType: "image/png",
    dataBase64: "aaaa",
    aspectRatio: "1:1",
    hex: "#1B4F9C",
    kind: "foreground",
  });
  expect(JSON.stringify(recolor.contents)).toContain("#1B4F9C");
  expect(recolor.config.thinkingConfig.thinkingLevel).toBe(ThinkingLevel.HIGH);
});

test("aspect ratio follows the source frame", () => {
  expect(nearestAspectRatio(720, 960)).toBe("3:4");
  expect(nearestAspectRatio(640, 640)).toBe("1:1");
});
