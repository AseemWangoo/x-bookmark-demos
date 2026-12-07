import { z } from "zod";

import type { DeskEvent, ModePayload, TaskPayload } from "../shared/types.ts";
import { readEnv, type DeskEnv } from "./env.ts";
import { loadTask, TASK_TITLE } from "./fixture.ts";
import { runDesk } from "./loop.ts";

const runRequest = z.object({
  harness: z.enum(["freehand", "heavy"]),
  mode: z.enum(["recorded", "live"]).default("recorded"),
});

export function createApp(options: { env: Record<string, string | undefined> }) {
  const env: DeskEnv = readEnv(options.env);
  return {
    env,
    handle(request: Request): Response | Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/mode") {
        const body: ModePayload = {
          demo: env.demo,
          liveAvailable: Boolean(env.apiKey),
          model: env.model,
          sdk: "ai@7.1.0",
          gateway: "@ai-sdk/gateway@4.0.162",
          sandbox: true,
          defaultMode: "recorded",
        };
        return json(body);
      }
      if (request.method === "GET" && url.pathname === "/api/task") {
        const task = loadTask();
        const body: TaskPayload = {
          title: TASK_TITLE,
          source: task.source,
          tests: task.tests,
          sourceName: "fare.ts",
          testName: "fare.test.ts",
        };
        return json(body);
      }
      if (request.method === "POST" && url.pathname === "/api/run") {
        return runStream(request, env);
      }
      return json({ error: "not found" }, 404);
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function runStream(request: Request, env: DeskEnv): Promise<Response> {
  let payload: z.infer<typeof runRequest>;
  try {
    payload = runRequest.parse(await request.json());
  } catch {
    return json({ error: "expected { harness: freehand | heavy, mode?: recorded | live }" }, 400);
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: DeskEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        await runDesk({
          harness: payload.harness,
          mode: payload.mode,
          env,
          signal: request.signal,
          emit,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "run failed";
        emit({ type: "error", message });
        emit({ type: "done", passed: false, error: message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
      connection: "keep-alive",
    },
  });
}
