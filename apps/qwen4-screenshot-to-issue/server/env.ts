export type AppEnv = {
  ollamaHost: string;
  openRouterKey: string;
  port: number;
};

export function readEnv(env: Record<string, string | undefined>): AppEnv {
  const raw = env.OLLAMA_HOST?.trim() || "http://127.0.0.1:11434";
  let ollamaHost = "http://127.0.0.1:11434";
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") ollamaHost = url.origin;
  } catch {
    ollamaHost = "http://127.0.0.1:11434";
  }
  const port = Number(env.PORT ?? 8787);
  return {
    ollamaHost,
    openRouterKey: env.OPENROUTER_API_KEY?.trim() ?? "",
    port: Number.isFinite(port) && port > 0 ? port : 8787,
  };
}
