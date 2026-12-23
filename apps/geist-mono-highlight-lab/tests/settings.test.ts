import { expect, test } from "bun:test";

import {
  clampDpth,
  clampThme,
  isFractionalThme,
  nearestPreset,
  roundThme,
  snappingNote,
  themeStep,
} from "../shared/settings.ts";

test("THME and DPTH clamp to the font axis ranges", () => {
  expect(clampThme(-2)).toBe(0);
  expect(clampThme(9)).toBe(6);
  expect(clampThme(1.5)).toBe(1.5);
  expect(clampDpth(-4)).toBe(0);
  expect(clampDpth(140)).toBe(100);
  expect(clampDpth(33.6)).toBe(34);
});

test("nearest preset mapping rounds to Off through Mono", () => {
  expect(nearestPreset(0.2)).toBe(0);
  expect(nearestPreset(1.5)).toBe(2);
  expect(nearestPreset(2.4)).toBe(2);
  expect(nearestPreset(5.6)).toBe(6);
  expect(nearestPreset(99)).toBe(6);
});

test("Blend keeps tenths; standard rounds to integers", () => {
  expect(themeStep("blend")).toBe(0.1);
  expect(themeStep("standard")).toBe(1);
  expect(roundThme(1.54, "blend")).toBe(1.5);
  expect(roundThme(1.5, "standard")).toBe(2);
});

test("snapping note appears only for fractional THME on the standard font", () => {
  expect(snappingNote(1.5, "standard")).toContain("snaps to the nearest preset");
  expect(snappingNote(1.5, "standard")).toContain("Blend is needed for fractional themes");
  expect(snappingNote(1.5, "blend")).toBeNull();
  expect(snappingNote(2, "standard")).toBeNull();
  expect(snappingNote(2, "blend")).toBeNull();
  expect(isFractionalThme(1.5)).toBe(true);
  expect(isFractionalThme(2)).toBe(false);
});
