import { createApp } from "./http.ts";

const app = createApp();

Bun.serve({
  hostname: "127.0.0.1",
  port: app.env.port,
  fetch: (request) => app.handle(request),
});

console.log(
  `raw-signal-router api http://127.0.0.1:${app.env.port} live=${app.env.geminiApiKey.length > 0 ? "on" : "off"}`,
);
