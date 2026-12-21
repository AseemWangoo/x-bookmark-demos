import { createApp } from "./http.ts";

const app = createApp({ env: process.env });

Bun.serve({
  hostname: "127.0.0.1",
  port: app.env.port,
  fetch: (request) => app.handle(request),
});

console.log(`gpt-live-studio api http://127.0.0.1:${app.env.port}`);
