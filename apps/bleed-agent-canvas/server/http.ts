import { BLEED_VERSION } from "../shared/bleed.ts";
import type { ModeResponse, RunEvent } from "../shared/types.ts";
import { bleedCliPath } from "../scripts/setup-bleed.ts";
import { hasChrome, openaiApiKey, openaiModel, platformOk } from "./env.ts";
import { fixtureLabel, loadFixtureBytes, loadFixtureSession } from "./fixture.ts";
import { replayFixture, runLive } from "./runner.ts";
import { getRun } from "./session-store.ts";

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
  const origin = request.headers.get("Origin");

  if (request.method === "OPTIONS") {
    if (!originAllowed(origin)) return new Response("origin not allowed", { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin!) });
  }

  if (url.pathname === "/api/mode" && request.method === "GET") {
    if (origin && !originAllowed(origin)) return json({ error: "origin not allowed" }, 403, origin);
    return json(await modePayload(), 200, origin);
  }

  if (url.pathname === "/api/fixture/design.bleed" && request.method === "GET") {
    const session = await loadFixtureSession();
    const bytes = await loadFixtureBytes(session.outputs.bleedFile);
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/vnd.bleed.document+zip",
        "Content-Disposition": 'attachment; filename="design.bleed"',
        ...(origin && originAllowed(origin) ? corsHeaders(origin) : {}),
      },
    });
  }

  const runBleed = url.pathname.match(/^\/api\/runs\/([^/]+)\/design\.bleed$/);
  if (runBleed && request.method === "GET") {
    const outputs = getRun(runBleed[1] ?? "");
    if (!outputs) return json({ error: "run not found" }, 404, origin);
    return new Response(outputs.bleedBytes, {
      headers: {
        "Content-Type": "application/vnd.bleed.document+zip",
        "Content-Disposition": `attachment; filename="${outputs.bleedFilename}"`,
        ...(origin && originAllowed(origin) ? corsHeaders(origin) : {}),
      },
    });
  }

  if (url.pathname === "/api/run" && request.method === "POST") {
    if (origin && !originAllowed(origin) && origin !== `http://127.0.0.1:${port}`) {
      return json({ error: "origin not allowed" }, 403, origin);
    }
    if (running) return json({ error: "a run is already in progress" }, 409, origin);
    const body = await readBody(request);
    if (!body.ok) return json({ error: body.error }, body.status, origin);

    const brief = body.value.brief.trim() || "pricing page for a coffee subscription";
    const wantReplay = body.value.replay === true || !openaiApiKey();
    const runId = crypto.randomUUID();
    running = true;
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        const send = (event: RunEvent) => {
          controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`));
        };
        try {
          if (wantReplay) await replayFixture({ runId, onEvent: send });
          else await runLive({ runId, brief, onEvent: send });
        } catch (error) {
          send({ type: "error", message: error instanceof Error ? error.message : String(error) });
        } finally {
          running = false;
          controller.close();
        }
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        ...(origin && originAllowed(origin) ? corsHeaders(origin) : {}),
      },
    });
  }

  return json({ error: "not found" }, 404, origin);
}

async function modePayload(): Promise<ModeResponse> {
  const session = await loadFixtureSession();
  const cli = await bleedCliPath();
  const key = openaiApiKey();
  const model = key ? openaiModel() : null;
  return {
    mode: key ? "live" : "replay",
    model,
    bleed: {
      installed: Boolean(cli),
      version: BLEED_VERSION,
      platformOk: platformOk(),
      message: !platformOk()
        ? "This demo needs Linux x86-64 for the Bleed binary."
        : cli
          ? null
          : "Bleed binary not installed. Replay still works.",
    },
    chrome: hasChrome(),
    fixture: {
      kind: session.kind,
      label: fixtureLabel(session),
      brief: session.brief,
      recordedAtIst: session.recordedAtIst,
      renderer: session.renderer,
    },
  };
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(origin && originAllowed(origin) ? corsHeaders(origin) : {}),
    },
  });
}

async function readBody(
  request: Request,
): Promise<{ ok: true; value: { brief: string; replay: boolean } } | { ok: false; error: string; status: number }> {
  const text = await request.text();
  if (text.length > 8_000) return { ok: false, error: "body too large", status: 413 };
  try {
    const parsed = text ? (JSON.parse(text) as { brief?: unknown; replay?: unknown }) : {};
    return {
      ok: true,
      value: {
        brief: typeof parsed.brief === "string" ? parsed.brief : "",
        replay: parsed.replay === true,
      },
    };
  } catch {
    return { ok: false, error: "invalid JSON", status: 400 };
  }
}
