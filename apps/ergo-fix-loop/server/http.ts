import { z } from "zod";

import { createCompletionClient, type CompletionRequest } from "./complete.ts";
import { modePayload, scrubSecrets } from "./env.ts";
import { continueRun, createRunStore, readRun, startRun, type CompletionClient, type RunRecord } from "./loop.ts";

const startSchema = z.object({
  action: z.literal("start"),
  mode: z.enum(["recorded", "live"]).default("recorded"),
  target: z.enum(["openrouter", "bedrock"]).default("openrouter"),
  source: z.string().max(20_000),
  tests: z.string().max(20_000),
});

const stepSchema = z.object({
  action: z.literal("step"),
  runId: z.string().uuid(),
});

const bodySchema = z.discriminatedUnion("action", [startSchema, stepSchema]);

export function createApp(options: {
  env: Record<string, string | undefined>;
  client?: CompletionClient;
  store?: Map<string, RunRecord>;
}) {
  const store = options.store ?? createRunStore();
  return {
    handle(request: Request): Promise<Response> {
      return handle(request, options.env, options.client, store);
    },
  };
}

async function handle(
  request: Request,
  env: Record<string, string | undefined>,
  client: CompletionClient | undefined,
  store: Map<string, RunRecord>,
): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/mode") return json(modePayload(env), 200, env);
  const runMatch = /^\/api\/run\/([0-9a-f-]{36})$/.exec(url.pathname);
  if (request.method === "GET" && runMatch) {
    const view = readRun(store, runMatch[1] ?? "");
    if (!view) return json({ error: "Unknown run." }, 404, env);
    return json(view, 200, env);
  }
  if (request.method === "POST" && url.pathname === "/api/run") return postRun(request, env, client, store);
  return json({ error: "Not found." }, 404, env);
}

async function postRun(
  request: Request,
  env: Record<string, string | undefined>,
  client: CompletionClient | undefined,
  store: Map<string, RunRecord>,
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected JSON." }, 400, env);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid run request." }, 400, env);
  if (parsed.data.action === "start") {
    const view = await startRun({
      source: parsed.data.source,
      tests: parsed.data.tests,
      requestedMode: parsed.data.mode,
      target: parsed.data.target,
      env,
      store,
    });
    return json(view, 200, env);
  }
  const result = await continueRun({
    runId: parsed.data.runId,
    env,
    store,
    client: clientFor(env, client),
  });
  if (!result.ok) return json({ error: result.error }, result.status, env);
  return json(result.view, 200, env);
}

function clientFor(env: Record<string, string | undefined>, client: CompletionClient | undefined): CompletionClient | undefined {
  if (client) return client;
  if (!env.OPENROUTER_API_KEY?.trim() && !env.AWS_BEARER_TOKEN_BEDROCK?.trim()) return undefined;
  return createCompletionClient(env);
}

export type { CompletionRequest };
function json(body: unknown, status: number, env: Record<string, string | undefined>): Response {
  return new Response(scrubSecrets(JSON.stringify(body), env), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
