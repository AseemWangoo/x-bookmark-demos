import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { extractHtml } from "../src/extract/extract.ts";
import { loadHtmlx } from "../src/wasm/load.ts";

const root = join(import.meta.dir, "..");

test("Blood wasm and JS outputs match on bundled samples and edge cases", async () => {
  const wasm = readFileSync(join(root, "public/htmlx.wasm"));
  const { runner } = await loadHtmlx(wasm);
  const samples = ["tiny.html", "shop.html", "article.html", "docs.html"].map((name) =>
    readFileSync(join(root, "public/samples", name), "utf8"),
  );
  const edges = [
    "",
    "Fish &amp; chips &lt;tag&gt;",
    "<a href=foo/bar baz>odd</a><p unclosed",
    "<!-- c --><!DOCTYPE html><?pi x?><p>A&nbsp;B</p>",
    "café 東京 words",
  ];
  for (const html of [...samples, ...edges]) {
    expect(runner.extractHtml(html)).toBe(extractHtml(html));
  }
});
