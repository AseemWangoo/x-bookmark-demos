import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { KERNEL_BODY_LIMIT } from "../shared/limits.ts";
import { execInSession, kernelMode, killSession, samplesDir } from "./sessions.ts";

const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
]);

export function originAllowed(origin: string | null): boolean {
  if (!origin) return false;
  return ALLOWED_ORIGINS.has(origin);
}

export async function handleRequest(request: Request): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    if (!originAllowed(origin)) return new Response("origin not allowed", { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin!) });
  }

  const url = new URL(request.url);
  if (url.pathname === "/api/health" && request.method === "GET") {
    if (origin && !originAllowed(origin)) return json({ error: "origin not allowed" }, 403, origin);
    const mode = await kernelMode();
    return json({ ok: true, ...mode }, 200, origin);
  }

  if (url.pathname === "/api/samples" && request.method === "GET") {
    if (origin && !originAllowed(origin)) return json({ error: "origin not allowed" }, 403, origin);
    return json({ files: readSamples() }, 200, origin);
  }

  if (!originAllowed(origin)) {
    return json({ error: "origin not allowed" }, 403, origin);
  }

  if (url.pathname === "/api/kernel/exec" && request.method === "POST") {
    const body = await readBody(request);
    if (!body.ok) return json({ error: body.error }, body.status, origin);
    const sessionId = typeof body.value.sessionId === "string" ? body.value.sessionId : "";
    const code = typeof body.value.code === "string" ? body.value.code : "";
    if (!sessionId || !code) return json({ error: "sessionId and code are required" }, 400, origin);
    const timeoutMs = typeof body.value.timeoutMs === "number" ? body.value.timeoutMs : undefined;
    const result = await execInSession(sessionId, code, timeoutMs);
    return json(result, 200, origin);
  }

  if (url.pathname === "/api/kernel/kill" && request.method === "POST") {
    const body = await readBody(request);
    if (!body.ok) return json({ error: body.error }, body.status, origin);
    const sessionId = typeof body.value.sessionId === "string" ? body.value.sessionId : "";
    if (sessionId) killSession(sessionId);
    return json({ ok: true }, 200, origin);
  }

  return json({ error: "not found" }, 404, origin);
}

async function readBody(
  request: Request,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string; status: number }> {
  const length = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(length) && length > KERNEL_BODY_LIMIT) {
    return { ok: false, error: "body too large", status: 413 };
  }
  const text = await request.text();
  if (text.length > KERNEL_BODY_LIMIT) {
    return { ok: false, error: "body too large", status: 413 };
  }
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object") return { ok: false, error: "invalid json", status: 400 };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, error: "invalid json", status: 400 };
  }
}

function readSamples(): Record<string, string> {
  const dir = samplesDir();
  const files: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    if (name === "LICENSES.md") continue;
    files[name] = readFileSync(join(dir, name), "utf8");
  }
  return files;
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !originAllowed(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(origin),
    },
  });
}
