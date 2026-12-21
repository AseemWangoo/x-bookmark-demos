export type AppEnv = {
  openaiKey: string;
  port: number;
  allowedOrigins: string[];
};

const DEFAULT_ORIGINS = [
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

export function readEnv(env: Record<string, string | undefined>): AppEnv {
  const port = Number(env.PORT ?? 8787);
  return {
    openaiKey: env.OPENAI_API_KEY?.trim() ?? "",
    port: Number.isFinite(port) && port > 0 ? port : 8787,
    allowedOrigins: DEFAULT_ORIGINS,
  };
}
