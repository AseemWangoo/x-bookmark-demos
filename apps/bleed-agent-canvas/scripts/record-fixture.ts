import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

import { BLEED_VERSION } from "../shared/bleed.ts";
import {
  extractBleedArchive,
  extractExportCode,
  extractRenderer,
  extractRenderSize,
  extractStandaloneHtml,
  summarizeToolResult,
} from "../shared/extract.ts";
import type { FixtureCall, FixtureSession } from "../shared/types.ts";
import { bleedCliPath } from "./setup-bleed.ts";
import { COFFEE_BRIEF, COFFEE_TREE } from "./coffee-tree.ts";
import { McpClient, spawnBleedMcp } from "../server/mcp-client.ts";

const root = join(import.meta.dir, "..");
const fixtureDir = join(root, "fixtures");
const runDir = join(root, "runs", `record-${Date.now()}`);

function formatIst(date: Date): string {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
}

const cli = await bleedCliPath();
if (!cli) throw new Error("Bleed binary not installed. Run bun run setup.");

await rm(fixtureDir, { recursive: true, force: true });
await mkdir(fixtureDir, { recursive: true });
await mkdir(runDir, { recursive: true });

const proc = spawnBleedMcp(cli, runDir);
const client = new McpClient(proc);
const calls: FixtureCall[] = [];

async function logged(
  name: string,
  args: Record<string, unknown>,
  source: "script" | "server",
): Promise<{ text: string; imageBase64: string | null }> {
  const started = Date.now();
  const result = await client.call(name, args);
  const durationMs = Date.now() - started;
  const imageBytes = result.imageBase64 ? Buffer.from(result.imageBase64, "base64").byteLength : null;
  const call: FixtureCall = {
    name,
    args,
    durationMs,
    summary: summarizeToolResult(name, result.text, imageBytes),
    source,
    renderer: extractRenderer(result.text) ?? undefined,
  };
  if (result.imageBase64) {
    const imageFile = `render-call-${calls.length + 1}.png`;
    await Bun.write(join(fixtureDir, imageFile), Buffer.from(result.imageBase64, "base64"));
    call.imageFile = imageFile;
  }
  calls.push(call);
  console.log(`${calls.length}. ${name} ${durationMs}ms ${call.summary}`);
  return { text: result.text, imageBase64: result.imageBase64 };
}

try {
  await client.initialize("bleed-agent-canvas-record");
  await logged("project_create", { name: "Coffee subscription pricing", path: "coffee-pricing.bleed" }, "script");
  await logged("doc_info", {}, "script");
  const created = await logged("node_create_tree", COFFEE_TREE, "script");
  const createdJson = JSON.parse(created.text) as { root_id?: string };
  const rootId = createdJson.root_id;
  const rendered = await logged("render_png", rootId ? { id: rootId } : {}, "script");
  await logged("lint_check", {}, "script");
  const htmlCode = await logged("export_code", { lang: "html", ...(rootId ? { id: rootId } : {}) }, "script");
  const reactCode = await logged("export_code", { lang: "react", ...(rootId ? { id: rootId } : {}) }, "script");
  const standalone = await logged("exec", { cmd: "export.html", params: { standalone: true } }, "script");
  const bleed = await logged("export_bleed", {}, "script");

  if (!rendered.imageBase64) throw new Error("render_png returned no image");
  const png = Buffer.from(rendered.imageBase64, "base64");
  await Bun.write(join(fixtureDir, "render.png"), png);
  await Bun.write(join(fixtureDir, "export-html.txt"), extractExportCode(htmlCode.text));
  await Bun.write(join(fixtureDir, "export-react.txt"), extractExportCode(reactCode.text));
  const standaloneHtml = extractStandaloneHtml(standalone.text);
  await Bun.write(join(fixtureDir, "standalone.html"), standaloneHtml);

  let archive;
  try {
    archive = extractBleedArchive(bleed.text);
  } catch (error) {
    const parsed = JSON.parse(bleed.text) as Record<string, unknown>;
    console.error("export_bleed keys:", Object.keys(parsed));
    throw error;
  }
  await Bun.write(join(fixtureDir, "design.bleed"), archive.bytes);

  const recordedAt = new Date();
  const size = extractRenderSize(rendered.text);
  const session: FixtureSession = {
    kind: "scripted",
    brief: COFFEE_BRIEF,
    recordedAt: recordedAt.toISOString(),
    recordedAtIst: formatIst(recordedAt),
    bleedVersion: BLEED_VERSION,
    renderer: extractRenderer(rendered.text) ?? "unknown",
    model: null,
    calls,
    outputs: {
      renderFile: "render.png",
      htmlCodeFile: "export-html.txt",
      reactCodeFile: "export-react.txt",
      standaloneHtmlFile: "standalone.html",
      bleedFile: "design.bleed",
      width: size.width,
      height: size.height,
    },
  };
  await Bun.write(join(fixtureDir, "session.json"), `${JSON.stringify(session, null, 2)}\n`);
  console.log(`Wrote scripted fixture (${session.recordedAtIst}, renderer ${session.renderer})`);
} finally {
  await client.close();
  await rm(runDir, { recursive: true, force: true });
}
