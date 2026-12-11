import { resolve, sep } from "node:path";

import { issuePrompt, parseIssueText } from "../shared/issue.ts";
import { draftRequestSchema, normalizeBase64 } from "../shared/schema.ts";
import {
  OLLAMA_MODEL,
  OPENROUTER_MODEL,
  PUBLISHER_CLAIMS,
  RUN_COMMAND,
  type ServerEvent,
  type StatusPayload,
} from "../shared/types.ts";
import { readEnv } from "./env.ts";
import { fixtureById, fixturesDir, loadFixtures } from "./fixtures.ts";
import type { FixtureFile } from "../shared/schema.ts";
import { streamOllama } from "./ollama.ts";
import { streamOpenRouter } from "./openrouter.ts";
import { playRecorded } from "./recorded.ts";

const encoder = new TextEncoder();

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type AppOptions = {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  now?: () => number;
  recordedDelayMs?: number;
  fixtures?: FixtureFile[];
};

export function createApp(options: AppOptions = {}) {
  const env = readEnv(options.env ?? process.env);
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const recordedDelayMs = options.recordedDelayMs ?? 70;
  const fixtures = options.fixtures ?? loadFixtures();
  const root = fixturesDir();

  return {
    env,
    fixtures,
    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/status") {
        return Response.json(await statusPayload(env, fixtures, fetchImpl));
      }
      if (request.method === "GET" && url.pathname.startsWith("/fixtures/")) {
        return serveFixture(root, url.pathname);
      }
      if (request.method === "POST" && url.pathname === "/api/draft") {
        return draftResponse(request, {
          env,
          fetchImpl,
          now,
          recordedDelayMs,
          fixtures,
        });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
  };
}

async function statusPayload(
  env: ReturnType<typeof readEnv>,
  fixtures: FixtureFile[],
  fetchImpl: FetchLike,
): Promise<StatusPayload> {
  return {
    defaultMode: "recorded",
    reasoning: "low",
    command: RUN_COMMAND,
    claims: PUBLISHER_CLAIMS,
    ollama: {
      model: OLLAMA_MODEL,
      host: env.ollamaHost,
      reachable: await probeOllama(env.ollamaHost, fetchImpl),
    },
    openrouter: {
      model: OPENROUTER_MODEL,
      configured: env.openRouterKey.length > 0,
    },
    fixtures: fixtures.map((fixture) => ({
      id: fixture.id,
      label: fixture.label,
      kind: fixture.kind,
      media: fixture.media,
      alt: fixture.alt,
    })),
  };
}

async function probeOllama(host: string, fetchImpl: FetchLike): Promise<boolean> {
  try {
    const response = await fetchImpl(`${host}/api/tags`, { signal: AbortSignal.timeout(400) });
    return response.ok;
  } catch {
    return false;
  }
}

async function serveFixture(root: string, pathname: string): Promise<Response> {
  const filePath = resolveFixturePath(root, pathname);
  if (!filePath) return Response.json({ error: "Not found" }, { status: 404 });
  const file = Bun.file(filePath);
  if (!(await file.exists())) return Response.json({ error: "Not found" }, { status: 404 });
  return new Response(file);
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
  if (!/\.(png|jpe?g|webp|mp4|webm)$/i.test(rel)) return null;
  const full = resolve(root, rel);
  const rootResolved = resolve(root);
  if (full !== rootResolved && !full.startsWith(`${rootResolved}${sep}`)) return null;
  return full;
}

async function draftResponse(request: Request, options: Required<Pick<AppOptions, "recordedDelayMs">> & {
  env: ReturnType<typeof readEnv>;
  fetchImpl: FetchLike;
  now: () => number;
  fixtures: FixtureFile[];
}): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }
  const parsed = draftRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid draft request." }, { status: 400 });
  }
  const input = parsed.data;
  const images = input.images.map((image) => ({
    mediaType: image.mediaType,
    dataBase64: normalizeBase64(image.dataBase64),
  }));
  const fixture = fixtureById(options.fixtures, input.fixtureId);
  if (input.fixtureId && !fixture) {
    return Response.json({ error: "Unknown fixture." }, { status: 404 });
  }
  if (input.mode === "recorded" && !fixture) {
    return Response.json(
      { error: "Recorded mode replays a saved fixture. Load a fixture, or switch to Live." },
      { status: 422 },
    );
  }
  if (input.mode === "live" && images.length === 0) {
    return Response.json({ error: "Live mode needs at least one image or sampled frame." }, { status: 422 });
  }

  const signal = request.signal;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (event: ServerEvent) => {
        if (signal.aborted) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        write({
          type: "meta",
          mode: input.mode,
          provider: input.mode === "recorded" ? "recorded" : input.provider,
          model:
            input.mode === "recorded"
              ? fixture?.meter.model ?? "qwen4-35b-a3b"
              : input.provider === "ollama"
                ? OLLAMA_MODEL
                : OPENROUTER_MODEL,
          reasoning: "low",
          fallback: null,
          fixtureId: fixture?.id ?? null,
          source: input.source,
        });
        if (input.mode === "recorded" && fixture) {
          await playRecorded({
            fixture,
            write,
            delayMs: options.recordedDelayMs,
            signal,
            fallback: null,
          });
          return;
        }
        const prompt = issuePrompt(input.source, images.length);
        let partial = "";
        const outcome =
          input.provider === "ollama"
            ? await streamOllama({
                host: options.env.ollamaHost,
                prompt,
                images,
                signal,
                fetchImpl: options.fetchImpl,
                now: options.now,
                onContent: (text) => {
                  partial += text;
                  write({ type: "delta", text });
                },
              })
            : await streamOpenRouter({
                apiKey: options.env.openRouterKey,
                prompt,
                images,
                signal,
                fetchImpl: options.fetchImpl,
                now: options.now,
                onContent: (text) => {
                  partial += text;
                  write({ type: "delta", text });
                },
              });
        if (!outcome.ok) {
          if (partial.length === 0 && fixture) {
            const who = input.provider === "ollama" ? `Ollama (${OLLAMA_MODEL})` : `OpenRouter (${OPENROUTER_MODEL})`;
            await playRecorded({
              fixture,
              write,
              delayMs: options.recordedDelayMs,
              signal,
              fallback: `${who} is unavailable (${outcome.message}). Playing the recorded fixture “${fixture.label}”. Meter numbers are recorded.`,
            });
            return;
          }
          write({ type: "error", message: outcome.message });
          if (partial.length > 0) {
            const parsedIssue = parseIssueText(partial);
            write({ type: "draft", draft: parsedIssue.draft, parsed: parsedIssue.parsed });
            if (outcome.meter) write({ type: "meter", meter: outcome.meter });
          }
          write({ type: "done" });
          return;
        }
        const parsedIssue = parseIssueText(outcome.text);
        write({ type: "draft", draft: parsedIssue.draft, parsed: parsedIssue.parsed });
        write({ type: "meter", meter: outcome.meter });
        write({ type: "done" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Draft failed.";
        write({ type: "error", message });
        write({ type: "done" });
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      // The request signal aborts upstream reads. Nothing else to spawn.
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
