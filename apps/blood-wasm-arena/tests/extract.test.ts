import { expect, test } from "bun:test";

import { extractHtml, extractHtmlBytes, parseExtractOutput } from "../src/extract/extract.ts";

test("empty input yields zero words and links", () => {
  expect(extractHtml("")).toBe("W 0\nL 0\n");
});

test("plain text lowercases ASCII words and keeps non-ASCII bytes", () => {
  expect(extractHtml("Hello WORLD café")).toBe("W 3\nhello\nworld\ncafé\nL 0\n");
});

test("tags separate words and comments are skipped", () => {
  const html = "one<!-- hidden words --><b>two</b>three";
  expect(extractHtml(html)).toBe("W 3\none\ntwo\nthree\nL 0\n");
});

test("script and style contents are skipped", () => {
  const html = "<style>cssword</style><p>keep</p><script>jsWORD</script>";
  expect(extractHtml(html)).toBe("W 1\nkeep\nL 0\n");
});

test("doctype and processing instructions are skipped", () => {
  const html = "<!doctype html><?xml version='1'?><p>ok</p>";
  expect(extractHtml(html)).toBe("W 1\nok\nL 0\n");
});

test("href quoting variants are collected and entity-decoded", () => {
  const html =
    `<a href="https://ex.com/?a=1&amp;b=2">d</a>` +
    `<a href='https://ex.com/s'>s</a>` +
    `<a href=https://ex.com/u>u</a>`;
  const out = parseExtractOutput(extractHtml(html));
  expect(out.links).toEqual(["https://ex.com/?a=1&b=2", "https://ex.com/s", "https://ex.com/u"]);
});

test("named decimal and hex entities decode; invalid entities stay as amp", () => {
  expect(extractHtml("A&amp;B &lt; &#67; &#x44; &nope;")).toBe(
    "W 5\na\nb\nc\nd\nnope\nL 0\n",
  );
  expect(extractHtml("&nope;")).toBe("W 1\nnope\nL 0\n");
});

test("nbsp becomes a space and splits words", () => {
  expect(extractHtml("left&nbsp;right")).toBe("W 2\nleft\nright\nL 0\n");
});

test("a lone < that does not start a tag is text", () => {
  expect(extractHtml("5 < 6")).toBe("W 2\n5\n6\nL 0\n");
});

test("output format is W header, words, L header, links", () => {
  const raw = extractHtml(`<a href="/x">Hi</a>`);
  expect(raw.startsWith("W 1\n")).toBe(true);
  expect(raw.includes("\nL 1\n/x\n")).toBe(true);
});

test("invalid UTF-8 bytes are kept as word bytes", () => {
  const bytes = new Uint8Array([0x61, 0xff, 0x62, 0x20, 0x63]);
  const out = new TextDecoder().decode(extractHtmlBytes(bytes));
  expect(out.startsWith("W 2\n")).toBe(true);
});
