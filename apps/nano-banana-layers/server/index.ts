import { createApp } from "./http.ts";

const app = createApp();

Bun.serve({
  hostname: "127.0.0.1",
  port: app.env.port,
  fetch: (request) => app.handle(request),
});

console.log(`nano-banana-layers api http://127.0.0.1:${app.env.port}`);
