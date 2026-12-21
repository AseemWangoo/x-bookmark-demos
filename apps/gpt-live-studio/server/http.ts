import { LIVE_SESSIONS_URL, MODEL_ID, SIMULATED_LABEL } from "../shared/labels.ts";
import { redactSecrets } from "../shared/redact.ts";
import { liveCreateResponseSchema, sessionRequestSchema } from "../shared/schema.ts";
import { buildLiveCreateBody } from "../shared/session.ts";
import { isSpeechEagerness, isVoiceId } from "../shared/labels.ts";
import { readEnv } from "./env.ts";

export const BODY_LIMIT_BYTES = 64 * 1024;

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type AppOptions = {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
};

export function createApp(options: AppOptions = {}) {
  const env = readEnv(options.env ?? process.env);
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    env,
    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/status") {
        return json({
          defaultMode: "simulated",
          model: MODEL_ID,
          keyConfigured: env.openaiKey.length > 0,
          simulatedLabel: SIMULATED_LABEL,
        });
      }
      if (request.method === "POST" && url.pathname === "/api/live/session") {
        return createLiveSession(request, env, fetchImpl);
      }
      return json({ error: "Not found" }, 404);
    },
  };
}

async function createLiveSession(
  request: Request,
  env: ReturnType<typeof readEnv>,
  fetchImpl: FetchLike,
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (!origin || !env.allowedOrigins.includes(origin)) {
    return json({ error: "Unexpected request origin", offerSimulated: true }, 403);
  }

  const raw = await readLimitedBody(request, BODY_LIMIT_BYTES);
  if (raw === "too-large") {
    return json({ error: "SDP offer is too large", offerSimulated: true }, 413);
  }
  if (raw === null) {
    return json({ error: "Expected JSON.", offerSimulated: true }, 400);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw) as unknown;
  } catch {
    return json({ error: "Expected JSON.", offerSimulated: true }, 400);
  }

  const parsed = sessionRequestSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return json({ error: "An SDP offer is required", offerSimulated: true }, 400);
  }
  if (!isSpeechEagerness(parsed.data.eagerness) || !isVoiceId(parsed.data.voice)) {
    return json({ error: "Invalid session controls.", offerSimulated: true }, 400);
  }

  if (!env.openaiKey) {
    return json(
      {
        error: "OPENAI_API_KEY is not set on the server.",
        offerSimulated: true,
      },
      503,
    );
  }

  const body = buildLiveCreateBody({
    sdp: parsed.data.sdp,
    eagerness: parsed.data.eagerness,
    voice: parsed.data.voice,
  });

  try {
    const upstream = await fetchImpl(LIVE_SESSIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return json(
        {
          error: redactSecrets(`Live session creation failed (${upstream.status}).`, env.openaiKey),
          offerSimulated: true,
        },
        upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502,
      );
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      return json({ error: "Live session creation failed.", offerSimulated: true }, 502);
    }
    const created = liveCreateResponseSchema.safeParse(payload);
    if (!created.success) {
      return json({ error: "Live session creation failed.", offerSimulated: true }, 502);
    }
    const responseBody = {
      session: { id: created.data.session.id },
      transport: { type: "webrtc" as const, sdp: created.data.transport.sdp },
    };
    const serialized = JSON.stringify(responseBody);
    if (serialized.includes(env.openaiKey)) {
      return json({ error: "Live session creation failed.", offerSimulated: true }, 502);
    }
    return new Response(serialized, {
      status: 201,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Live session creation failed.";
    return json(
      {
        error: redactSecrets(message, env.openaiKey),
        offerSimulated: true,
      },
      502,
    );
  }
}

async function readLimitedBody(request: Request, limit: number): Promise<string | null | "too-large"> {
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > limit) return "too-large";
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return "too-large";
      }
      chunks.push(next.value);
    }
  } catch {
    return null;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // already cancelled
    }
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
