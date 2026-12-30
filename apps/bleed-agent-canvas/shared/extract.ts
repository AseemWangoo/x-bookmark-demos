function decodeBase64(data: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const cleaned = data.replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = alphabet.indexOf(cleaned[i] ?? "A");
    const b = alphabet.indexOf(cleaned[i + 1] ?? "A");
    const cChar = cleaned[i + 2] ?? "=";
    const dChar = cleaned[i + 3] ?? "=";
    const c = cChar === "=" ? 0 : alphabet.indexOf(cChar);
    const d = dChar === "=" ? 0 : alphabet.indexOf(dChar);
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    bytes.push((triple >> 16) & 255);
    if (cChar !== "=") bytes.push((triple >> 8) & 255);
    if (dChar !== "=") bytes.push(triple & 255);
  }
  return Uint8Array.from(bytes);
}

export function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
  try {
    const value = JSON.parse(trimmed) as unknown;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractStandaloneHtml(text: string): string {
  const parsed = parseJsonObject(text);
  if (parsed && typeof parsed.html === "string") return parsed.html;
  return text;
}

export function extractExportCode(text: string): string {
  const parsed = parseJsonObject(text);
  if (parsed && typeof parsed.code === "string") return parsed.code;
  return text;
}

export function extractBleedArchive(text: string): { filename: string; bytes: Uint8Array } {
  const parsed = parseJsonObject(text);
  if (!parsed) throw new Error("export_bleed did not return JSON");
  const filename = typeof parsed.filename === "string" ? parsed.filename : "design.bleed";
  const data =
    (typeof parsed.bleed_base64 === "string" && parsed.bleed_base64) ||
    (typeof parsed.data === "string" && parsed.data) ||
    (typeof parsed.base64 === "string" && parsed.base64) ||
    (typeof parsed.bytes_base64 === "string" && parsed.bytes_base64) ||
    (typeof parsed.archive === "string" && parsed.archive) ||
    "";
  if (!data) throw new Error("export_bleed JSON has no base64 archive field");
  return { filename, bytes: decodeBase64(data) };
}

export function extractRenderer(text: string): string | null {
  const parsed = parseJsonObject(text);
  if (parsed && typeof parsed.renderer === "string") return parsed.renderer;
  return null;
}

export function extractRenderSize(text: string): { width: number; height: number } {
  const parsed = parseJsonObject(text);
  const width = parsed && typeof parsed.width === "number" ? parsed.width : 0;
  const height = parsed && typeof parsed.height === "number" ? parsed.height : 0;
  return { width, height };
}

export function summarizeToolResult(name: string, text: string, imageBytes: number | null): string {
  const parsed = parseJsonObject(text);
  if (name === "render_png" && parsed) {
    const renderer = typeof parsed.renderer === "string" ? parsed.renderer : "unknown";
    const width = typeof parsed.width === "number" ? parsed.width : "?";
    const height = typeof parsed.height === "number" ? parsed.height : "?";
    return `PNG ${width}×${height} · renderer ${renderer}${imageBytes ? ` · ${imageBytes} bytes` : ""}`;
  }
  if (name === "lint_check" && parsed) {
    return `lint errors ${parsed.errors ?? "?"} · warnings ${parsed.warnings ?? "?"} · nodes ${parsed.checked_nodes ?? "?"}`;
  }
  if (name === "node_create_tree" && parsed) {
    return `created ${parsed.created_count ?? "?"} nodes · root ${parsed.root_id ?? parsed.id ?? "?"}`;
  }
  if (name === "project_create" && parsed) {
    return `created ${parsed.path ?? parsed.name ?? "project"} · ${parsed.mode ?? "local"}`;
  }
  if (name === "export_code" && parsed) {
    const code = typeof parsed.code === "string" ? parsed.code : "";
    return `${parsed.lang ?? "code"} export · ${code.length} chars`;
  }
  if (name === "export_bleed" && parsed) {
    return `${parsed.filename ?? "design.bleed"} · ${parsed.size_bytes ?? "?"} bytes`;
  }
  if (name === "exec" && parsed && typeof parsed.html === "string") {
    return `standalone HTML · ${parsed.html.length} chars`;
  }
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= 180) return compact || (imageBytes ? `image ${imageBytes} bytes` : "ok");
  return `${compact.slice(0, 177)}…`;
}

export function isStandaloneHtmlDocument(html: string): boolean {
  const trimmed = html.trim().toLowerCase();
  return trimmed.startsWith("<!doctype html") && trimmed.includes("<html") && !trimmed.includes("src=\"http");
}
