const KEYISH = /\b(sk-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]+)\b/g;

export function redactSecrets(text: string, secret?: string): string {
  let out = text.replace(KEYISH, "[redacted]");
  if (secret && secret.length > 0) {
    out = out.split(secret).join("[redacted]");
  }
  return out;
}

export function containsSecret(text: string, secret: string): boolean {
  if (!secret) return false;
  return text.includes(secret);
}
