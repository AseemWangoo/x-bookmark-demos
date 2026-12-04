import { createApp } from "./http.ts";
import { stage } from "./stage.ts";

stage("buggy");

const app = createApp(process.env);
const port = Number(process.env.PORT ?? 8787);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  idleTimeout: 0,
  fetch: (request) => app.handle(request),
});

console.log(`oracle bug hunt api http://127.0.0.1:${port}`);
