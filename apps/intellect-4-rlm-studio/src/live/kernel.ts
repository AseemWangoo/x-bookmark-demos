export type KernelHealth = {
  ok: boolean;
  python: boolean;
  kernelLabel: string;
  kernelKind: "python" | "javascript";
};

export type KernelExecResponse = {
  stdout: string;
  stderr: string;
  error: string | null;
  durationMs: number;
  variables: Array<{ name: string; type: string; repr: string }>;
  timedOut: boolean;
  kernelKind: "python" | "javascript";
  kernelLabel: string;
};

export async function fetchHealth(): Promise<KernelHealth> {
  const response = await fetch("/api/health");
  if (!response.ok) throw new Error("Kernel server is not reachable.");
  return (await response.json()) as KernelHealth;
}

export async function fetchSamples(): Promise<Record<string, string>> {
  const response = await fetch("/api/samples");
  if (!response.ok) throw new Error("Could not load bundled sample data.");
  const body = (await response.json()) as { files: Record<string, string> };
  return body.files;
}

export async function execKernel(sessionId: string, code: string): Promise<KernelExecResponse> {
  const response = await fetch("/api/kernel/exec", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, code }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || "Kernel exec failed.");
  }
  return (await response.json()) as KernelExecResponse;
}

export async function killKernel(sessionId: string): Promise<void> {
  await fetch("/api/kernel/kill", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}
