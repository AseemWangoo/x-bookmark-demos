import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, isAbsolute, resolve } from "node:path";

import type { BrowserInfo } from "../shared/types.ts";

const CANDIDATES = [
  "BLOODWRIGHT_DEMO_BROWSER",
  "/usr/bin/google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
] as const;

export async function findBrowser(): Promise<BrowserInfo> {
  const path = await resolveBrowserPath();
  if (!path) {
    throw new Error(
      "No Chromium-family binary found. Set BLOODWRIGHT_DEMO_BROWSER or install Chrome/Chromium. This demo does not download Playwright browsers.",
    );
  }
  const version = await readBrowserVersion(path);
  return { path, version };
}

export async function resolveBrowserPath(): Promise<string | null> {
  const override = process.env.BLOODWRIGHT_DEMO_BROWSER;
  if (override) {
    const found = await findBinary(override);
    if (found) return found;
  }
  for (const candidate of CANDIDATES) {
    if (candidate === "BLOODWRIGHT_DEMO_BROWSER") continue;
    const found = await findBinary(candidate);
    if (found) return found;
  }
  return null;
}

async function findBinary(name: string): Promise<string | null> {
  if (name.includes("/") || isAbsolute(name)) {
    return (await isExecutable(name)) ? resolve(name) : null;
  }
  for (const directory of (process.env.PATH ?? "").split(delimiter).filter(Boolean)) {
    const path = resolve(directory, name);
    if (await isExecutable(path)) return path;
  }
  return null;
}

async function isExecutable(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function readBrowserVersion(path: string): Promise<string> {
  const proc = Bun.spawn([path, "--version"], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const text = (stdout || stderr).trim();
  if (code !== 0 || !text) return "unknown version";
  return text.split("\n")[0] ?? text;
}
