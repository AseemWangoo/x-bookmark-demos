import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

type Child = ReturnType<typeof Bun.spawn>;

function start(args: string[]): Child {
  return Bun.spawn(args, {
    cwd: root,
    env: process.env,
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    detached: true,
  });
}

function killGroup(pid: number): void {
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
}

const api = start(["bun", "--watch", "server/index.ts"]);
const web = start(["bun", "run", "vite", "--host", "127.0.0.1", "--port", "5173", "--strictPort"]);

let stopped = false;
function shutdown(): void {
  if (stopped) return;
  stopped = true;
  killGroup(api.pid);
  killGroup(web.pid);
}

process.on("SIGINT", () => {
  shutdown();
  process.exit(0);
});
process.on("SIGTERM", () => {
  shutdown();
  process.exit(0);
});

const code = await Promise.race([api.exited, web.exited]);
shutdown();
process.exit(code ?? 0);
