import { z } from "zod";

import { parseCitations } from "../shared/citations.ts";
import { MODEL_ID, RECORDED_BANNER, type AskView } from "../shared/types.ts";
import { hasApiKey, modePayload, readThinkingLevel } from "./env.ts";
import { classifyUpload, decodeBase64, listFixtureViews, loadFixtureById } from "./files.ts";
import { createGoogleClient, LIVE_MISSING_KEY, liveAsk, type GenaiLike } from "./gemini.ts";
import type { LoadedMedia } from "./media.ts";
import { cannedFixture, recordedAsk } from "./recorded.ts";

const askSchema = z.object({
  question: z.string().trim().min(1).max(2_000),
  mode: z.enum(["recorded", "live"]).optional(),
  fixtureId: z.string().trim().min(1).max(80).optional(),
  upload: z
    .object({
      name: z.string().trim().min(1).max(200),
      mimeType: z.string().trim().min(1).max(120),
      dataBase64: z.string().min(1).max(8_000_000),
      durationSec: z.number().positive().max(60 * 30).optional(),
      pageCount: z.number().int().positive().max(200).optional(),
    })
    .optional(),
});

export function createApp(options: {
  env: Record<string, string | undefined>;
  client?: GenaiLike;
}) {
  return {
    handle(request: Request): Promise<Response> {
      return handle(request, options.env, options.client);
    },
  };
}

async function handle(request: Request, env: Record<string, string | undefined>, client: GenaiLike | undefined): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/mode") return json(modePayload(env));
  if (request.method === "GET" && url.pathname === "/api/fixtures") return json({ fixtures: listFixtureViews() });
  if (request.method === "POST" && url.pathname === "/api/ask") return ask(request, env, client);
  return json({ error: "Not found." }, 404);
}

async function ask(request: Request, env: Record<string, string | undefined>, client: GenaiLike | undefined): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected JSON." }, 400);
  }
  const parsed = askSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.fixtureId && !parsed.data.upload)) {
    return json({ error: "A question and a fixture or an uploaded file are required." }, 400);
  }
  const media = await loadMedia(parsed.data);
  if (!media) return json({ error: "Use an mp4, wav, mp3, or PDF." }, 400);
  if (parsed.data.fixtureId && parsed.data.upload) {
    return json({ error: "Send a fixture or an upload, not both." }, 400);
  }
  const fixture = media.fixture;
  const requested = parsed.data.mode ?? "recorded";
  if (requested === "live") {
    if (!hasApiKey(env)) {
      const recorded = await recordedAsk(media.loaded, parsed.data.question, fixture);
      const view: AskView = {
        ...recorded,
        banner: RECORDED_BANNER,
        fallback: LIVE_MISSING_KEY,
        citations: parseCitations(recorded.answer),
      };
      return json(view);
    }
    const apiKey = env.GEMINI_API_KEY?.trim() ?? "";
    try {
      const liveClient = client ?? createGoogleClient(apiKey);
      const view = await liveAsk(liveClient, media.loaded, parsed.data.question, readThinkingLevel(env));
      return json(scrub(view, apiKey));
    } catch (error) {
      return json({ error: publicError(error, apiKey) }, 502);
    }
  }
  const view = await recordedAsk(media.loaded, parsed.data.question, fixture);
  return json(view);
}

async function loadMedia(body: z.infer<typeof askSchema>): Promise<{ loaded: LoadedMedia; fixture?: ReturnType<typeof cannedFixture> } | undefined> {
  if (body.fixtureId && !body.upload) {
    const fixture = cannedFixture(body.fixtureId);
    if (!fixture) return undefined;
    return { loaded: await loadFixtureById(fixture.id).then((value) => value!), fixture };
  }
  if (!body.upload) return undefined;
  const classified = classifyUpload(body.upload.name, body.upload.mimeType);
  if (!classified) return undefined;
  const bytes = decodeBase64(body.upload.dataBase64);
  if (bytes.byteLength === 0) return undefined;
  const loaded: LoadedMedia = {
    id: "upload",
    kind: classified.kind,
    mimeType: classified.mimeType,
    filename: body.upload.name,
    bytes,
    durationSec: body.upload.durationSec,
    pageCount: body.upload.pageCount,
    title: body.upload.name,
    src: "",
  };
  return { loaded, fixture: undefined };
}

function scrub(view: AskView, secret: string | undefined): AskView {
  const key = secret?.trim();
  if (!key) return view;
  return { ...view, answer: view.answer.replaceAll(key, "[redacted]"), model: MODEL_ID };
}

function publicError(error: unknown, secret: string | undefined): string {
  const message = error instanceof Error ? error.message : "Live ask failed.";
  const key = secret?.trim();
  const scrubbed = key ? message.replaceAll(key, "[redacted]") : message;
  return scrubbed.slice(0, 500);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
