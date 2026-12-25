let memoryKey: string | null = null;

export function holdKey(key: string): void {
  const trimmed = key.trim();
  memoryKey = trimmed.length > 0 ? trimmed : null;
}

export function forgetKey(): void {
  memoryKey = null;
}

export function currentKey(): string | null {
  return memoryKey;
}

export function redactSecret(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join("[redacted]");
}
