export type ModePayload = {
  live: boolean;
  model: string;
  engine: string;
  license: string;
};

export async function fetchMode(): Promise<ModePayload> {
  const response = await fetch("/api/mode");
  if (!response.ok) throw new Error("The mode endpoint did not answer.");
  return (await response.json()) as ModePayload;
}

export async function requestPipe(description: string): Promise<string> {
  const response = await fetch("/api/pipe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ description }),
  });
  const data = (await response.json()) as { pipe?: string; error?: string };
  if (!response.ok || !data.pipe) {
    throw new Error(data.error || "Live request failed.");
  }
  return data.pipe;
}
