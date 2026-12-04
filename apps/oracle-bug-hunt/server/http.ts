import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import type { ModePayload } from "../shared/types.ts";
import { gapSample } from "./env.ts";
import { appRoot } from "./root.ts";
import { runDesk } from "./run.ts";

const bodySchema = z.strictObject({
  implementation: z.enum(["buggy", "fixed"]),
});

export function createApp(env: NodeJS.ProcessEnv = process.env) {
  return {
    handle(request: Request): Promise<Response> {
      return handle(request, env);
    },
  };
}

export function modePayload(env: NodeJS.ProcessEnv): ModePayload {
  const pkg = JSON.parse(readFileSync(join(appRoot, "vendor/tanstack-oracles/package.json"), "utf8")) as {
    name: string;
    version: string;
    license: string;
  };
  if (pkg.name !== "@tanstack/oracles") throw new Error("Vendored package name is not @tanstack/oracles.");
  return {
    demo: env.DEMO === "1",
    packageName: "@tanstack/oracles",
    version: pkg.version,
    license: pkg.license,
    vendored: true,
    sample: gapSample(env),
  };
}

async function handle(request: Request, env: NodeJS.ProcessEnv): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/mode") return json(modePayload(env));
  if (request.method === "POST" && url.pathname === "/api/oracles/run") return run(request, env);
  return json({ error: "Not found." }, 404);
}

async function run(request: Request, env: NodeJS.ProcessEnv): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected JSON." }, 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "implementation must be buggy or fixed." }, 400);
  try {
    const view = await runDesk(parsed.data.implementation, { sample: gapSample(env) });
    return json(view);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Oracle run failed.";
    return json({ error: message }, 500);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
