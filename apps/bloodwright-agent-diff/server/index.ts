import { API_PORT } from "../shared/limits.ts";
import { handleRequest } from "./http.ts";

const port = Number(process.env.PORT ?? API_PORT);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: (request) => handleRequest(request, port),
});

function shutdown(): void {
  server.stop(true);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`Bloodwright Agent Diff server on http://127.0.0.1:${port}`);
console.log(`Corner shop fixture on http://127.0.0.1:${port}/shop/`);
