import { defaultPipeClient } from "./gateway.ts";
import { createApp } from "./http.ts";
import { readLive } from "./env.ts";

const live = readLive(process.env);
const app = createApp({
  live: live.live,
  model: live.model,
  complete: (description) => defaultPipeClient({ model: live.model, description }),
});

const port = Number(process.env.SCULTA_API_PORT ?? 8787);
Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: (request) => app.handle(request),
});

console.log(`sculta part forge api live=${live.live} http://127.0.0.1:${port}`);
