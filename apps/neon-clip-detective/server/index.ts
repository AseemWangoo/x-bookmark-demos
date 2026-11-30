import { createApp } from "./http.ts";

const app = createApp({ env: process.env });
const port = Number(process.env.PORT ?? 8787);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: (request) => app.handle(request),
});

console.log(`neon clip detective api http://127.0.0.1:${port}`);
