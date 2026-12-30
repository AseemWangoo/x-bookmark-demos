import { existsSync } from "node:fs";

import { DEFAULT_MODEL } from "../shared/bleed.ts";

export function openaiApiKey(): string | null {
  const value = process.env.OPENAI_API_KEY?.trim();
  return value ? value : null;
}

export function openaiModel(): string {
  const value = process.env.OPENAI_MODEL?.trim();
  return value || DEFAULT_MODEL;
}

export function hasChrome(): boolean {
  const candidates = [
    process.env.BLEED_CHROME,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/opt/google/chrome/chrome",
  ];
  return candidates.some((path) => Boolean(path) && existsSync(path!));
}

export function platformOk(): boolean {
  return process.platform === "linux" && process.arch === "x64";
}
