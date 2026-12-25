import { KERNEL_PORT } from "../shared/limits.ts";
import { handleRequest } from "./http.ts";
import { killAllSessions } from "./sessions.ts";

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: KERNEL_PORT,
  fetch: handleRequest,
});

function shutdown(): void {
  killAllSessions();
  server.stop(true);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`local Python kernel listening on http://127.0.0.1:${KERNEL_PORT}`);
