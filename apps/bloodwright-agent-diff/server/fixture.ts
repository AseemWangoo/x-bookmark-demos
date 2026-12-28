import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const SHOP_ROOT = join(import.meta.dir, "..", "fixture", "shop");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

export async function serveFixture(pathname: string): Promise<Response | null> {
  if (pathname === "/shop") {
    return new Response(null, { status: 302, headers: { Location: "/shop/" } });
  }
  if (!pathname.startsWith("/shop/")) return null;
  const relative = pathname.slice("/shop/".length) || "index.html";
  const safe = normalize(relative).replace(/^(\.\.(\/|\\|$))+/, "");
  if (safe.startsWith("..")) return new Response("not found", { status: 404 });
  const filePath = join(SHOP_ROOT, safe === "" ? "index.html" : safe);
  if (!filePath.startsWith(SHOP_ROOT)) return new Response("not found", { status: 404 });
  try {
    const body = await readFile(filePath);
    const type = TYPES[extname(filePath)] ?? "application/octet-stream";
    return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch {
    return new Response("not found", { status: 404 });
  }
}

export function fixtureUrl(port: number): string {
  return `http://127.0.0.1:${port}/shop/`;
}
