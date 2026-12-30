import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

import { summarizeToolResult } from "../shared/extract.ts";
import {
  extractBleedArchive,
  extractExportCode,
  extractRenderer,
  extractRenderSize,
  extractStandaloneHtml,
} from "../shared/extract.ts";
import { liveBadge } from "../shared/labels.ts";
import type { RunEvent, RunOutputs } from "../shared/types.ts";
import { bleedCliPath } from "../scripts/setup-bleed.ts";
import { runOpenAiAgent } from "./agent.ts";
import { openaiApiKey, openaiModel } from "./env.ts";
import {
  fixtureLabel,
  loadFixtureBytes,
  loadFixtureSession,
  loadFixtureText,
  pngDataUrl,
} from "./fixture.ts";
import { McpClient, spawnBleedMcp } from "./mcp-client.ts";
import { putRun } from "./session-store.ts";

const root = join(import.meta.dir, "..");

export async function replayFixture(options: {
  runId: string;
  onEvent: (event: RunEvent) => void;
}): Promise<void> {
  const session = await loadFixtureSession();
  const label = fixtureLabel(session);
  options.onEvent({ type: "start", mode: "replay", label, brief: session.brief });

  let index = 0;
  for (const call of session.calls) {
    index += 1;
    options.onEvent({
      type: "tool_call",
      index,
      name: call.name,
      args: call.args,
      source: call.source,
    });
    await Bun.sleep(Math.max(call.durationMs, 60));
    let imageDataUrl: string | undefined;
    if (call.imageFile) {
      imageDataUrl = pngDataUrl(await loadFixtureBytes(call.imageFile));
    }
    options.onEvent({
      type: "tool_result",
      index,
      name: call.name,
      durationMs: call.durationMs,
      summary: call.summary,
      imageDataUrl,
      renderer: call.renderer,
    });
  }

  const png = await loadFixtureBytes(session.outputs.renderFile);
  const html = await loadFixtureText(session.outputs.htmlCodeFile);
  const react = await loadFixtureText(session.outputs.reactCodeFile);
  const standaloneHtml = await loadFixtureText(session.outputs.standaloneHtmlFile);
  const bleedBytes = await loadFixtureBytes(session.outputs.bleedFile);
  const outputs: RunOutputs = {
    png,
    pngMime: "image/png",
    renderer: session.renderer,
    width: session.outputs.width,
    height: session.outputs.height,
    html,
    react,
    standaloneHtml,
    bleedBytes,
    bleedFilename: "design.bleed",
  };
  putRun(options.runId, outputs);
  emitOutputs(options.onEvent, options.runId, outputs);
  options.onEvent({ type: "done", label });
}

export async function runLive(options: {
  runId: string;
  brief: string;
  onEvent: (event: RunEvent) => void;
}): Promise<void> {
  const apiKey = openaiApiKey();
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set. Replay the labeled fixture instead.");
  const cli = await bleedCliPath();
  if (!cli) throw new Error("Bleed binary not installed. Replay still works.");

  const model = openaiModel();
  const label = liveBadge(model);
  options.onEvent({ type: "start", mode: "live", label, brief: options.brief });

  const runDir = join(root, "runs", options.runId);
  await mkdir(runDir, { recursive: true });
  const proc = spawnBleedMcp(cli, runDir);
  const client = new McpClient(proc);
  let index = 0;
  try {
    await client.initialize("bleed-agent-canvas");
    await runOpenAiAgent({
      apiKey,
      model,
      brief: options.brief,
      client,
      onEvent: options.onEvent,
      nextIndex: () => {
        index += 1;
        return index;
      },
    });

    const outputs = await collectServerOutputs(client, options.onEvent, () => {
      index += 1;
      return index;
    });
    putRun(options.runId, outputs);
    emitOutputs(options.onEvent, options.runId, outputs);
    options.onEvent({ type: "done", label });
  } finally {
    await client.close();
    await rm(runDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function collectServerOutputs(
  client: McpClient,
  onEvent: (event: RunEvent) => void,
  nextIndex: () => number,
): Promise<RunOutputs> {
  const render = await loggedCall(client, onEvent, nextIndex, "render_png", {});
  if (!render.imageBase64) throw new Error("Bleed render_png returned no image");
  const html = await loggedCall(client, onEvent, nextIndex, "export_code", { lang: "html" });
  const react = await loggedCall(client, onEvent, nextIndex, "export_code", { lang: "react" });
  const standalone = await loggedCall(client, onEvent, nextIndex, "exec", {
    cmd: "export.html",
    params: { standalone: true },
  });
  const bleed = await loggedCall(client, onEvent, nextIndex, "export_bleed", {});
  const archive = extractBleedArchive(bleed.text);
  const size = extractRenderSize(render.text);
  return {
    png: Uint8Array.from(Buffer.from(render.imageBase64, "base64")),
    pngMime: render.imageMime ?? "image/png",
    renderer: extractRenderer(render.text) ?? "unknown",
    width: size.width,
    height: size.height,
    html: extractExportCode(html.text),
    react: extractExportCode(react.text),
    standaloneHtml: extractStandaloneHtml(standalone.text),
    bleedBytes: archive.bytes,
    bleedFilename: archive.filename,
  };
}

async function loggedCall(
  client: McpClient,
  onEvent: (event: RunEvent) => void,
  nextIndex: () => number,
  name: string,
  args: Record<string, unknown>,
) {
  const index = nextIndex();
  onEvent({ type: "tool_call", index, name, args, source: "server" });
  const started = Date.now();
  const result = await client.call(name, args);
  const durationMs = Date.now() - started;
  const imageBytes = result.imageBase64 ? Buffer.from(result.imageBase64, "base64").byteLength : null;
  onEvent({
    type: "tool_result",
    index,
    name,
    durationMs,
    summary: summarizeToolResult(name, result.text, imageBytes),
    imageDataUrl: result.imageBase64
      ? `data:${result.imageMime ?? "image/png"};base64,${result.imageBase64}`
      : undefined,
    renderer: extractRenderer(result.text) ?? undefined,
  });
  return result;
}

function emitOutputs(onEvent: (event: RunEvent) => void, runId: string, outputs: RunOutputs): void {
  onEvent({
    type: "render",
    pngDataUrl: pngDataUrl(outputs.png, outputs.pngMime),
    renderer: outputs.renderer,
    width: outputs.width,
    height: outputs.height,
  });
  onEvent({
    type: "export",
    html: outputs.html,
    react: outputs.react,
    standaloneHtml: outputs.standaloneHtml,
  });
  onEvent({
    type: "bleed",
    filename: outputs.bleedFilename,
    downloadPath: `/api/runs/${runId}/design.bleed`,
  });
}
