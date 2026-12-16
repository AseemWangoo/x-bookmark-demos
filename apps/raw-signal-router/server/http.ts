import { resolve, sep } from "node:path";

import { blockForSample, recordedHit, sampleByName, SAMPLES } from "../fixtures/catalog.ts";
import { BATCH_NOTE, MODEL_ID, PUBLISHER_CLAIMS, RECORDED_HAND_AUTHORED, RUN_COMMAND } from "../shared/labels.ts";
import { mapMime } from "../shared/mime.ts";
import { decideSchema } from "../shared/schema.ts";
import type { DecideHit, SampleMeta, StatusPayload } from "../shared/types.ts";
import { readEnv, type AppEnv } from "./env.ts";
import { callDecision, createDecisionsCaller, type DecisionsCaller } from "./gemini.ts";
import { redactSecrets } from "./redact.ts";

const BATCH_CONCURRENCY = 4;
const NO_KEY_NOTICE = "Live mode is off until a server key is set. Showing recorded fixture (hand-authored).";

export type AppOptions = {
  env?: Record<string, string | undefined>;
  caller?: DecisionsCaller;
  mediaRoot?: string;
};

export function createApp(options: AppOptions = {}) {
  const env = readEnv(options.env ?? process.env);
  const mediaRoot = options.mediaRoot ?? defaultMediaRoot();

  return {
    env,
    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/status") {
        return Response.json(await statusPayload(env, mediaRoot));
      }
      if (request.method === "GET" && url.pathname.startsWith("/fixtures/media/")) {
        return serveMedia(mediaRoot, url.pathname);
      }
      if (request.method === "GET" && url.pathname.startsWith("/fixtures/previews/")) {
        return servePreview(previewRoot(mediaRoot), url.pathname);
      }
      if (request.method === "POST" && url.pathname === "/api/decide") {
        return decide(request, env, mediaRoot, options.caller);
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
  };
}

function defaultMediaRoot(): string {
  return resolve(import.meta.dir, "../fixtures/media");
}

function previewRoot(mediaRoot: string): string {
  return resolve(mediaRoot, "../previews");
}

async function statusPayload(env: AppEnv, mediaRoot: string): Promise<StatusPayload> {
  const samples: SampleMeta[] = [];
  for (const sample of SAMPLES) {
    const file = Bun.file(resolve(mediaRoot, sample.name));
    const bytes = (await file.exists()) ? file.size : 0;
    samples.push({
      name: sample.name,
      mime: sample.mime,
      blockType: blockForSample(sample),
      title: sample.title,
      note: sample.note,
      bytes,
    });
  }
  return {
    model: MODEL_ID,
    defaultMode: "recorded",
    liveAvailable: env.geminiApiKey.length > 0,
    command: RUN_COMMAND,
    batchConcurrency: BATCH_CONCURRENCY,
    batchNote: BATCH_NOTE,
    claims: PUBLISHER_CLAIMS,
    samples,
  };
}

async function serveMedia(mediaRoot: string, pathname: string): Promise<Response> {
  const name = safeMediaName(pathname);
  if (!name || !sampleByName(name)) return Response.json({ error: "Not found" }, { status: 404 });
  const full = resolve(mediaRoot, name);
  const root = resolve(mediaRoot);
  if (full !== root && !full.startsWith(`${root}${sep}`)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const file = Bun.file(full);
  if (!(await file.exists())) return Response.json({ error: "Not found" }, { status: 404 });
  const sample = sampleByName(name);
  return new Response(file, {
    headers: { "content-type": sample?.mime ?? "application/octet-stream" },
  });
}

async function servePreview(root: string, pathname: string): Promise<Response> {
  const name = safeMediaName(pathname.replace("/fixtures/previews/", "/fixtures/media/"));
  if (!name || !name.endsWith(".png")) return Response.json({ error: "Not found" }, { status: 404 });
  const sampleName = name.slice(0, -".png".length);
  const sample = sampleByName(sampleName);
  if (!sample || (sample.mime !== "application/pdf" && sample.mime !== "video/mp4")) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const full = resolve(root, name);
  const rootResolved = resolve(root);
  if (full !== rootResolved && !full.startsWith(`${rootResolved}${sep}`)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const file = Bun.file(full);
  if (!(await file.exists())) return Response.json({ error: "Not found" }, { status: 404 });
  return new Response(file, { headers: { "content-type": "image/png" } });
}

function safeMediaName(pathname: string): string | null {
  let name = pathname.slice("/fixtures/media/".length);
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  if (!name || name.includes("/") || name.includes("\\") || name.includes("\0")) return null;
  if (name === "." || name === "..") return null;
  return name;
}

async function decide(
  request: Request,
  env: AppEnv,
  mediaRoot: string,
  caller: DecisionsCaller | undefined,
): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = decideSchema.safeParse(body.value);
  if (!parsed.success) return Response.json({ error: "Invalid decide request." }, { status: 400 });
  const input = parsed.data;
  const sample = input.sample ? sampleByName(input.sample) : undefined;
  if (input.sample && !sample) return Response.json({ error: "Unknown sample." }, { status: 404 });

  if (input.mode === "recorded") {
    if (!sample) {
      return Response.json(
        {
          error: "Recorded mode replays bundled samples. Switch to live to score a new file.",
          provenance: RECORDED_HAND_AUTHORED,
        },
        { status: 422 },
      );
    }
    return Response.json(recordedHit(sample));
  }

  if (!env.geminiApiKey) {
    if (!sample) {
      return Response.json(
        { error: "Live mode is off until a server key is set.", provenance: RECORDED_HAND_AUTHORED },
        { status: 422 },
      );
    }
    return jsonRecorded(sample, NO_KEY_NOTICE);
  }

  const loaded = await loadInline(input, mediaRoot);
  if (!loaded.ok) {
    if (sample) return jsonRecorded(sample, loaded.notice);
    return Response.json({ error: loaded.notice, provenance: RECORDED_HAND_AUTHORED }, { status: 422 });
  }

  const mapped = mapMime(loaded.mime);
  if (!mapped) {
    const notice = `Unsupported media type ${loaded.mime}.`;
    if (sample) return jsonRecorded(sample, notice);
    return Response.json({ error: notice }, { status: 415 });
  }

  const liveCaller = caller ?? createDecisionsCaller(env.geminiApiKey);
  try {
    const hit = await callDecision(liveCaller, {
      block: mapped.block,
      data: loaded.data,
      mimeType: mapped.mimeType,
      name: loaded.name,
      signal: request.signal,
    });
    return Response.json(hit);
  } catch (error: unknown) {
    const message = redactSecrets(error instanceof Error ? error.message : "Live call failed.", [env.geminiApiKey]);
    const notice = `Live call failed (${message}). Showing recorded fixture (hand-authored).`;
    if (sample) return jsonRecorded(sample, notice);
    return Response.json(
      {
        error: notice,
        provenance: RECORDED_HAND_AUTHORED,
        fallback: { notice },
      },
      { status: 422 },
    );
  }
}

function jsonRecorded(sample: NonNullable<ReturnType<typeof sampleByName>>, notice: string): Response {
  const hit: DecideHit = {
    ...recordedHit(sample),
    fallback: { notice },
  };
  return Response.json(hit);
}

async function loadInline(
  input: { sample?: string; file?: { name: string; mime: string; dataBase64: string } },
  mediaRoot: string,
): Promise<{ ok: true; name: string; mime: string; data: string } | { ok: false; notice: string }> {
  if (input.sample) {
    const sample = sampleByName(input.sample);
    if (!sample) return { ok: false, notice: "Unknown sample." };
    const file = Bun.file(resolve(mediaRoot, sample.name));
    if (!(await file.exists())) return { ok: false, notice: "Sample media is missing on the server." };
    const bytes = await file.bytes();
    return { ok: true, name: sample.name, mime: sample.mime, data: Buffer.from(bytes).toString("base64") };
  }
  if (!input.file) return { ok: false, notice: "Send a sample name or a file." };
  return {
    ok: true,
    name: input.file.name,
    mime: input.file.mime,
    data: stripDataUrl(input.file.dataBase64),
  };
}

function stripDataUrl(value: string): string {
  const comma = value.indexOf(",");
  if (value.startsWith("data:") && comma >= 0) return value.slice(comma + 1);
  return value;
}

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, response: Response.json({ error: "Expected JSON." }, { status: 400 }) };
  }
}
