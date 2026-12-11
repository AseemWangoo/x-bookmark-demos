import { z } from "zod";

const bodySchema = z.object({
  description: z.string().trim().min(1).max(2000),
});

export type AppOptions = {
  live: boolean;
  model: string;
  complete: (description: string) => Promise<string>;
};

const LIVE_OFF = "Live needs AI_GATEWAY_API_KEY on the server. Presets run with no key.";

export function createApp(options: AppOptions): { handle(request: Request): Promise<Response> } {
  return {
    async handle(request) {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/api/mode") {
        return Response.json({
          live: options.live,
          model: options.model,
          engine: "sculta-3d@0.4.6",
          license: "GPL-3.0-or-later",
        });
      }
      if (request.method === "POST" && url.pathname === "/api/pipe") {
        if (!options.live) {
          return Response.json({ error: LIVE_OFF }, { status: 503 });
        }
        let json: unknown;
        try {
          json = await request.json();
        } catch {
          return Response.json({ error: "Expected JSON." }, { status: 400 });
        }
        const parsed = bodySchema.safeParse(json);
        if (!parsed.success) {
          return Response.json({ error: "Description must be 1–2000 characters." }, { status: 400 });
        }
        try {
          const pipe = await options.complete(parsed.data.description);
          return Response.json({ pipe, model: options.model });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Live request failed.";
          return Response.json({ error: message }, { status: 502 });
        }
      }
      return Response.json({ error: "Not found." }, { status: 404 });
    },
  };
}
