import type { SvgText } from "./types.ts";

const TEXT_RE = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;

export function readSvgTexts(svg: string): SvgText[] {
  const texts: SvgText[] = [];
  for (const match of svg.matchAll(TEXT_RE)) {
    const attrs = match[1] ?? "";
    const idMatch = /\bid="([^"]+)"/.exec(attrs);
    const id = idMatch?.[1] ?? `text-${texts.length}`;
    texts.push({ id, text: decodeXml(match[2] ?? "") });
  }
  return texts;
}

export function writeSvgText(svg: string, id: string, text: string): string {
  const pattern = new RegExp(
    `(<text\\b[^>]*\\bid="${escapeRegExp(id)}"[^>]*>)([\\s\\S]*?)(</text>)`,
  );
  if (!pattern.test(svg)) return svg;
  return svg.replace(pattern, `$1${escapeXml(text)}$3`);
}

export function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function decodeXml(value: string): string {
  return value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
