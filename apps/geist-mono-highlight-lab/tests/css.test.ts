import { expect, test } from "bun:test";

import { buildCssSnippet } from "../shared/css.ts";

test("CSS snippet uses the Blend file, fractional THME, DPTH, palette, and font-kerning none", () => {
  const css = buildCssSnippet({
    fontFile: "blend",
    thme: 1.5,
    dpth: 42,
    palette: "dark",
    familyMode: "highlight",
  });
  expect(css).toContain('url("./GeistMonoHighlight-Blend.woff2")');
  expect(css).toContain('font-family: "Geist Mono Highlight Blend", monospace');
  expect(css).toContain("font-kerning: none");
  expect(css).toContain('font-variation-settings: "THME" 1.5, "DPTH" 42');
  expect(css).toContain("font-palette: dark");
});

test("CSS snippet uses the standard file and integer THME", () => {
  const css = buildCssSnippet({
    fontFile: "standard",
    thme: 4,
    dpth: 100,
    palette: "light",
    familyMode: "highlight",
  });
  expect(css).toContain('url("./GeistMonoHighlight.woff2")');
  expect(css).toContain('font-family: "Geist Mono Highlight", monospace');
  expect(css).toContain("font-kerning: none");
  expect(css).toContain('font-variation-settings: "THME" 4, "DPTH" 100');
  expect(css).toContain("font-palette: light");
});

test("plain family still emits the chosen Highlight @font-face file", () => {
  const css = buildCssSnippet({
    fontFile: "blend",
    thme: 1,
    dpth: 100,
    palette: "custom",
    familyMode: "plain",
  });
  expect(css).toContain('url("./GeistMonoHighlight-Blend.woff2")');
  expect(css).toContain('font-family: "Geist Mono", monospace');
  expect(css).toContain("font-palette: --lab-custom");
  expect(css).toContain("@font-palette-values --lab-custom");
});
