import { API_BODY_LIMIT } from "../shared/limits.ts";
import type { LiveEvent } from "../shared/types.ts";
import { findBrowser } from "./browser.ts";
import { fixtureUrl, serveFixture } from "./fixture.ts";
import { runComparison } from "./runner.ts";

const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
]);

let running = false;

export function originAllowed(origin: string | null): boolean {
  if (!origin) return false;
  return ALLOWED_ORIGINS.has(origin);
}

export async function handleRequest(request: Request, port: number): Promise<Response> {
  const url = new URL(request.url);
  const fixture = await serveFixture(url.pathname);
  if (fixture) return fixture;

  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    if (!originAllowed(origin)) return new Response("origin not allowed", { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin!) });
  }

  if (url.pathname === "/api/health" && request.method === "GET") {
    if (origin && !originAllowed(origin)) return json({ error: "origin not allowed" }, 403, origin);
    try {
      const browser = await findBrowser();
      return json({ ok: true, runtime: `Bun ${Bun.version}`, browser, browserError: null }, 200, origin);
    } catch (error) {
      return json(
        {
          ok: false,
          runtime: `Bun ${Bun.version}`,
          browser: null,
          browserError: error instanceof Error ? error.message : String(error),
        },
        200,
        origin,
      );
    }
  }

  if (url.pathname === "/api/run" && request.method === "POST") {
    if (origin && !originAllowed(origin) && origin !== `http://127.0.0.1:${port}`) {
      return json({ error: "origin not allowed" }, 403, origin);
    }
    if (running) return json({ error: "a comparison is already running" }, 409, origin);
    const body = await readBody(request);
    if (!body.ok) return json({ error: body.error }, body.status, origin);
    const runs = body.value.runs === 3 ? 3 : 1;
    let browser;
    try {
      browser = await findBrowser();
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : String(error) }, 400, origin);
    }

    running = true;
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        const send = (event: LiveEvent) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };
        try {
          await runComparison({
            runs,
            browser,
            fixtureUrl: fixtureUrl(port),
            onEvent: send,
          });
        } catch (error) {
          send({ type: "error", message: error instanceof Error ? error.message : String(error) });
        } finally {
          running = false;
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
        ...corsHeaders(origin),
      },
    });
  }

  return json({ error: "not found" }, 404, origin);
}

async function readBody(
  request: Request,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string; status: number }> {
  const length = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(length) && length > API_BODY_LIMIT) {
    return { ok: false, error: "body too large", status: 413 };
  }
  const text = await request.text();
  if (text.length > API_BODY_LIMIT) return { ok: false, error: "body too large", status: 413 };
  if (!text) return { ok: true, value: {} };
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object") return { ok: false, error: "invalid json", status: 400 };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, error: "invalid json", status: 400 };
  }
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
