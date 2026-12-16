import { join } from "node:path";

import { spawnOwned } from "../server/proc.ts";

const cwd = join(import.meta.dir, "..");
const api = spawnOwned(["bun", "--watch", "server/index.ts"], { cwd, env: process.env });
const web = spawnOwned(["bun", "run", "vite", "--host", "127.0.0.1", "--port", "5173", "--strictPort"], {
  cwd,
  env: process.env,
});

let stopped = false;
function shutdown(): void {
  if (stopped) return;
  stopped = true;
  api.stop();
  web.stop();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const code = await Promise.race([api.exited, web.exited]);
shutdown();
process.exit(code ?? 0);
