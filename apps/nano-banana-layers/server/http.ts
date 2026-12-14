import { resolve, sep } from "node:path";

import { nearestAspectRatio } from "../shared/aspect.ts";
import { PUBLISHER_CLAIMS } from "../shared/claims.ts";
import {
  decomposeSchema,
  recolorSchema,
  stripDataUrl,
  svgRequestSchema,
  type FixtureMeta,
} from "../shared/schema.ts";
import { readSvgTexts } from "../shared/svg.ts";
import {
  DEFAULT_FIXTURE_ID,
  LIVE_PROVENANCE,
  MODEL_ID,
  RECORDED_PROVENANCE,
  RUN_COMMAND,
  type DecomposeResponse,
  type LayerPayload,
  type RecolorResponse,
  type StatusPayload,
  type SvgPayload,
  type SvgResponse,
} from "../shared/types.ts";
import { readEnv, type AppEnv } from "./env.ts";
import {
  aspectFor,
  createGeminiCaller,
  decomposeRequest,
  readModelImages,
  recolorRequest,
  svgLayerRequest,
  type GeminiCaller,
} from "./gemini.ts";
import { parseLayerParts, toDataUrl } from "./layers.ts";
import { fixtureById, fixturesRoot, loadFixtures, recordedResponse } from "./recorded.ts";
import { redactSecrets } from "./redact.ts";

export type AppOptions = {
  env?: Record<string, string | undefined>;
  fixtures?: FixtureMeta[];
  gemini?: GeminiCaller;
};

export function createApp(options: AppOptions = {}) {
  const env = readEnv(options.env ?? process.env);
  const fixturesPromise = options.fixtures ? Promise.resolve(options.fixtures) : loadFixtures();

  return {
    env,
    async handle(request: Request): Promise<Response> {
      const fixtures = await fixturesPromise;
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/status") {
        return Response.json(statusPayload(env, fixtures));
      }
      if (request.method === "GET" && url.pathname.startsWith("/fixtures/")) {
        return serveFixture(fixturesRoot(), url.pathname);
      }
      if (request.method === "POST" && url.pathname === "/api/decompose") {
        return decompose(request, env, fixtures, options.gemini);
      }
      if (request.method === "POST" && url.pathname === "/api/svg") {
        return svgRoute(request, env, fixtures, options.gemini);
      }
      if (request.method === "POST" && url.pathname === "/api/recolor") {
        return recolor(request, env, options.gemini);
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
  };
}

function statusPayload(env: AppEnv, fixtures: FixtureMeta[]): StatusPayload {
  return {
    model: MODEL_ID,
    defaultMode: "recorded",
    modeLabel: "recorded",
    liveAvailable: env.geminiApiKey.length > 0,
    command: RUN_COMMAND,
    claims: PUBLISHER_CLAIMS,
    fixtures: fixtures.map((fixture) => ({
      id: fixture.id,
      label: fixture.label,
      alt: fixture.alt,
      provenance: fixture.provenance,
      width: fixture.width,
      height: fixture.height,
      aspectRatio: fixture.aspectRatio,
    })),
  };
}

async function serveFixture(root: string, pathname: string): Promise<Response> {
  const filePath = resolveFixturePath(root, pathname);
  if (!filePath) return Response.json({ error: "Not found" }, { status: 404 });
  const file = Bun.file(filePath);
  if (!(await file.exists())) return Response.json({ error: "Not found" }, { status: 404 });
  const type = contentType(filePath);
  return new Response(file, type ? { headers: { "content-type": type } } : undefined);
}

function contentType(filePath: string): string | null {
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) return "image/jpeg";
  if (filePath.endsWith(".webp")) return "image/webp";
  return null;
}

function resolveFixturePath(root: string, pathname: string): string | null {
  let rel = pathname.slice("/fixtures/".length);
  try {
    rel = decodeURIComponent(rel);
  } catch {
    return null;
  }
  if (!rel || rel.includes("\0")) return null;
  const parts = rel.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) return null;
  if (!/\.(png|jpe?g|webp|svg)$/i.test(rel)) return null;
  const full = resolve(root, rel);
  const rootResolved = resolve(root);
  if (full !== rootResolved && !full.startsWith(`${rootResolved}${sep}`)) return null;
  return full;
}

async function decompose(
  request: Request,
  env: AppEnv,
  fixtures: FixtureMeta[],
  gemini: GeminiCaller | undefined,
): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = decomposeSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: "Invalid decompose request." }, { status: 400 });
  const input = parsed.data;
  const image = input.image
    ? { mimeType: input.image.mimeType, dataBase64: stripDataUrl(input.image.dataBase64) }
    : null;
  const fixture = fixtureById(fixtures, input.fixtureId);
  if (input.fixtureId && !fixture) return Response.json({ error: "Unknown fixture." }, { status: 404 });

  if (input.mode === "recorded") {
    if (!fixture) {
      return Response.json(
        { error: "Recorded mode replays a hand-authored fixture. Load a sample, or switch to live." },
        { status: 422 },
      );
    }
    return Response.json(await recordedResponse(fixture));
  }

  const fallbackFixture = fixture ?? fixtureById(fixtures, DEFAULT_FIXTURE_ID);
  if (!fallbackFixture) return Response.json({ error: "Recorded fixture is missing." }, { status: 500 });

  if (!env.geminiApiKey) {
    return jsonRecordedFallback(
      fallbackFixture,
      "Live mode is off until a server API key is set. Showing recorded fixture (hand-authored).",
    );
  }
  if (!image) {
    return Response.json({ error: "Live mode needs an image." }, { status: 422 });
  }

  const caller = gemini ?? createGeminiCaller(env.geminiApiKey);
  const aspectRatio = aspectFor(input.width, input.height, nearestAspectRatio(fallbackFixture.width, fallbackFixture.height));
  try {
    const response = await caller.generateContent(
      decomposeRequest({
        mimeType: image.mimeType,
        dataBase64: image.dataBase64,
        aspectRatio,
        signal: request.signal,
      }),
    );
    const parsedParts = readModelImages(response);
    if (parsedParts.images.length === 0) throw new Error("The model returned no image layers.");
    const payload = livePayload({
      images: parsedParts.images,
      svgMarkup: parsedParts.svgMarkup,
      width: input.width ?? fallbackFixture.width,
      height: input.height ?? fallbackFixture.height,
      aspectRatio,
      fixtureId: fixture?.id ?? null,
    });
    return Response.json(payload);
  } catch (error: unknown) {
    const message = redactSecrets(error instanceof Error ? error.message : "Live call failed.", [
      env.geminiApiKey,
    ]);
    return jsonRecordedFallback(
      fallbackFixture,
      `Live call failed (${message}). Showing recorded fixture (hand-authored).`,
    );
  }
}

async function svgRoute(
  request: Request,
  env: AppEnv,
  fixtures: FixtureMeta[],
  gemini: GeminiCaller | undefined,
): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = svgRequestSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: "Invalid SVG request." }, { status: 400 });
  const input = parsed.data;
  const fixture = fixtureById(fixtures, input.fixtureId);
  if (input.fixtureId && !fixture) return Response.json({ error: "Unknown fixture." }, { status: 404 });
  const fallbackFixture = fixture ?? fixtureById(fixtures, DEFAULT_FIXTURE_ID);
  if (!fallbackFixture) return Response.json({ error: "Recorded fixture is missing." }, { status: 500 });

  if (input.mode === "recorded" || !env.geminiApiKey) {
    const recorded = await recordedResponse(fallbackFixture);
    const payload: SvgResponse = {
      applied: recorded.svg !== null,
      mode: "recorded",
      provenance: RECORDED_PROVENANCE,
      fallback: {
        notice:
          input.mode === "live"
            ? "Live mode is off until a server API key is set. Showing recorded fixture (hand-authored)."
            : "SVG text below is a recorded fixture (hand-authored).",
      },
      svg: recorded.svg,
    };
    return Response.json(payload);
  }

  const image = input.image
    ? { mimeType: input.image.mimeType, dataBase64: stripDataUrl(input.image.dataBase64) }
    : null;
  if (!image) return Response.json({ error: "Live SVG layering needs an image." }, { status: 422 });

  const caller = gemini ?? createGeminiCaller(env.geminiApiKey);
  const aspectRatio = aspectFor(input.width, input.height, nearestAspectRatio(fallbackFixture.width, fallbackFixture.height));
  try {
    const response = await caller.generateContent(
      svgLayerRequest({
        mimeType: image.mimeType,
        dataBase64: image.dataBase64,
        aspectRatio,
        signal: request.signal,
      }),
    );
    const parsedParts = parseLayerParts(response.candidates?.[0]?.content?.parts ?? []);
    if (!parsedParts.svgMarkup) throw new Error("The model returned no SVG part.");
    const payload: SvgResponse = {
      applied: true,
      mode: "live",
      provenance: LIVE_PROVENANCE,
      fallback: null,
      svg: svgPayload(parsedParts.svgMarkup, LIVE_PROVENANCE),
    };
    return Response.json(payload);
  } catch (error: unknown) {
    const message = redactSecrets(error instanceof Error ? error.message : "Live SVG call failed.", [
      env.geminiApiKey,
    ]);
    const recorded = await recordedResponse(fallbackFixture);
    const payload: SvgResponse = {
      applied: recorded.svg !== null,
      mode: "recorded",
      provenance: RECORDED_PROVENANCE,
      fallback: {
        notice: `Live SVG layering failed (${message}). Showing recorded fixture (hand-authored).`,
      },
      svg: recorded.svg,
    };
    return Response.json(payload);
  }
}

async function recolor(
  request: Request,
  env: AppEnv,
  gemini: GeminiCaller | undefined,
): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = recolorSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: "Invalid recolour request." }, { status: 400 });
  const input = parsed.data;
  if (input.mode !== "live" || !env.geminiApiKey) {
    const payload: RecolorResponse = {
      applied: false,
      mode: "recorded",
      provenance: RECORDED_PROVENANCE,
      fallback: {
        notice:
          "Model recolour (live) did not run. Local tint is still only a local tint. Showing recorded mode.",
      },
      mime: null,
      dataUrl: null,
      label: "model recolour (live)",
    };
    return Response.json(payload);
  }
  const caller = gemini ?? createGeminiCaller(env.geminiApiKey);
  const aspectRatio = nearestAspectRatio(input.width, input.height);
  try {
    const response = await caller.generateContent(
      recolorRequest({
        mimeType: input.mimeType,
        dataBase64: stripDataUrl(input.dataBase64),
        aspectRatio,
        hex: input.hex,
        kind: input.kind,
        signal: request.signal,
      }),
    );
    const parsedParts = readModelImages(response);
    const image = parsedParts.images[0];
    if (!image) throw new Error("The model returned no recolour image.");
    const payload: RecolorResponse = {
      applied: true,
      mode: "live",
      provenance: LIVE_PROVENANCE,
      fallback: null,
      mime: image.mime,
      dataUrl: toDataUrl(image.mime, image.dataBase64),
      label: "model recolour (live)",
    };
    return Response.json(payload);
  } catch (error: unknown) {
    const message = redactSecrets(error instanceof Error ? error.message : "Live recolour failed.", [
      env.geminiApiKey,
    ]);
    const payload: RecolorResponse = {
      applied: false,
      mode: "recorded",
      provenance: RECORDED_PROVENANCE,
      fallback: {
        notice: `Live recolour failed (${message}). No model recolour was applied. Local tint is unchanged and is still a local tint. Showing recorded mode.`,
      },
      mime: null,
      dataUrl: null,
      label: "model recolour (live)",
    };
    return Response.json(payload);
  }
}

function livePayload(input: {
  images: ReturnType<typeof readModelImages>["images"];
  svgMarkup: string | null;
  width: number;
  height: number;
  aspectRatio: string;
  fixtureId: string | null;
}): DecomposeResponse {
  const layers: LayerPayload[] = input.images.map((image) => ({
    index: image.index,
    name: image.name,
    mime: image.mime,
    dataUrl: toDataUrl(image.mime, image.dataBase64),
    kind: image.kind,
    editableText: false,
  }));
  return {
    mode: "live",
    provenance: LIVE_PROVENANCE,
    model: MODEL_ID,
    fallback: null,
    fixtureId: input.fixtureId,
    width: input.width,
    height: input.height,
    aspectRatio: input.aspectRatio,
    layers,
    svg: input.svgMarkup ? svgPayload(input.svgMarkup, LIVE_PROVENANCE) : null,
    claims: PUBLISHER_CLAIMS,
  };
}

function svgPayload(markup: string, provenance: string): SvgPayload {
  return {
    mime: "image/svg+xml",
    markup,
    texts: readSvgTexts(markup),
    provenance,
  };
}

async function jsonRecordedFallback(fixture: FixtureMeta, notice: string): Promise<Response> {
  const recorded = await recordedResponse(fixture);
  const payload: DecomposeResponse = {
    ...recorded,
    fallback: { notice },
  };
  return Response.json(payload);
}

async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, response: Response.json({ error: "Expected JSON." }, { status: 400 }) };
  }
}
