import { createHash } from "node:crypto";
import { chmod, mkdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BLEED_DOWNLOAD_URL, BLEED_SHA256, BLEED_VERSION } from "../shared/bleed.ts";

const root = join(import.meta.dir, "..");
export const BLEED_DIR = join(root, ".bleed", BLEED_VERSION);
export const BLEED_CLI = join(BLEED_DIR, "Bleed.AppDir", "usr", "bin", "bleed");

export function sha256Hex(bytes: Uint8Array | Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function assertSha256(bytes: Uint8Array | Buffer, expected: string): void {
  const actual = sha256Hex(bytes);
  if (actual !== expected) {
    throw new Error(`Bleed tarball sha256 mismatch: got ${actual}, expected ${expected}`);
  }
}

export async function bleedCliPath(): Promise<string | null> {
  try {
    const info = await stat(BLEED_CLI);
    if (info.isFile()) return BLEED_CLI;
  } catch {
    // missing
  }
  return null;
}

async function downloadAndExtract(): Promise<void> {
  if (process.platform !== "linux" || process.arch !== "x64") {
    console.warn(
      `Bleed ${BLEED_VERSION} setup skipped: this demo needs Linux x86-64 (got ${process.platform}/${process.arch}).`,
    );
    return;
  }

  const existing = await bleedCliPath();
  if (existing) {
    console.log(`Bleed CLI already present at ${existing}`);
    return;
  }

  console.log(`Downloading Bleed ${BLEED_VERSION}…`);
  const response = await fetch(BLEED_DOWNLOAD_URL);
  if (!response.ok) {
    throw new Error(`Bleed download failed: HTTP ${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  assertSha256(bytes, BLEED_SHA256);

  await mkdir(BLEED_DIR, { recursive: true });
  const tarPath = join(tmpdir(), `bleed-${BLEED_VERSION}-${crypto.randomUUID()}.tar.gz`);
  await Bun.write(tarPath, bytes);
  try {
    const proc = Bun.spawn(["tar", "-xzf", tarPath, "-C", BLEED_DIR], {
      stdout: "inherit",
      stderr: "inherit",
    });
    const code = await proc.exited;
    if (code !== 0) throw new Error(`tar exited ${code}`);
  } finally {
    await rm(tarPath, { force: true });
  }

  const cli = await bleedCliPath();
  if (!cli) throw new Error(`Bleed CLI missing after extract: ${BLEED_CLI}`);
  await chmod(cli, 0o755);
  console.log(`Bleed ${BLEED_VERSION} installed at ${cli}`);
}

if (import.meta.main) {
  try {
    await downloadAndExtract();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Bleed setup did not finish: ${message}`);
    console.warn("bun install continues. Live runs need the binary; labeled replay still works.");
  }
}
