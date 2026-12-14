export type AppEnv = {
  geminiApiKey: string;
  port: number;
};

export function readEnv(env: Record<string, string | undefined>): AppEnv {
  const port = Number(env.PORT ?? 8787);
  return {
    geminiApiKey: env.GEMINI_API_KEY?.trim() ?? "",
    port: Number.isFinite(port) && port > 0 ? port : 8787,
  };
}
