import { expect, test } from "bun:test";

import { readSvgTexts, writeSvgText } from "../shared/svg.ts";

const svg = `<svg xmlns="http://www.w3.org/2000/svg"><text id="headline">Night market</text><text id="detail">registered layers</text></svg>`;

test("SVG text edits stay inside the addressed element", () => {
  const next = writeSvgText(svg, "headline", "Day & night <market>");
  expect(readSvgTexts(next)).toEqual([
    { id: "headline", text: "Day & night <market>" },
    { id: "detail", text: "registered layers" },
  ]);
  expect(next).toContain("Day &amp; night &lt;market&gt;");
  expect(next).toContain(">registered layers</text>");
});
