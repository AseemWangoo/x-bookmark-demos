import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchStatus, postDecompose, postRecolor, postSvg } from "@/lib/api.ts";
import { canvasToPng, downloadBlob, loadImage, renderStack, type PaintableLayer } from "@/lib/composite.ts";
import { readImageFile, type LocalImage } from "@/lib/files.ts";
import { deskLayerFromPayload, deskSvg, type DeskLayer, type DeskSvg } from "@/desk/model.ts";
import { LayerPanel } from "@/desk/LayerPanel.tsx";
import { writeSvgText } from "../shared/svg.ts";
import {
  RUN_COMMAND,
  type Claim,
  type DecomposeResponse,
  type RunMode,
  type StatusPayload,
} from "../shared/types.ts";

type StackState = {
  responseMode: RunMode;
  provenance: string;
  width: number;
  height: number;
  layers: DeskLayer[];
  svg: DeskSvg | null;
  overlayText: string;
  overlayVisible: boolean;
  fixtureId: string | null;
};

export default function App() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [mode, setMode] = useState<RunMode>("recorded");
  const [fixtureId, setFixtureId] = useState<string | null>(null);
  const [upload, setUpload] = useState<LocalImage | null>(null);
  const [stack, setStack] = useState<StackState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stackRef = useRef<StackState | null>(null);
  stackRef.current = stack;

  useEffect(() => {
    fetchStatus()
      .then(setStatus)
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "Status check failed.");
      });
  }, []);

  useEffect(() => {
    const current = stackRef.current;
    const canvas = canvasRef.current;
    if (!current || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let cancelled = false;
    const blob = { url: null as string | null };
    const extras = {
      includeBackground: true,
      overlayText: current.overlayText,
      overlayVisible: current.overlayVisible,
    };
    renderStack(ctx, current.width, current.height, paintables(current, false), {
      ...extras,
      svg: null,
    });
    void (async () => {
      let svgImage: HTMLImageElement | null = null;
      try {
        svgImage = await svgImageFor(current, blob);
      } catch {
        if (cancelled) return;
      }
      if (cancelled) {
        if (blob.url) URL.revokeObjectURL(blob.url);
        return;
      }
      renderStack(ctx, current.width, current.height, paintables(current, false), {
        ...extras,
        svg: svgImage,
      });
    })();
    return () => {
      cancelled = true;
      if (blob.url) URL.revokeObjectURL(blob.url);
    };
  }, [stack]);

  const liveAvailable = status?.liveAvailable ?? false;
  const claims: Claim[] = status?.claims ?? [];
  const fixtures = [...(status?.fixtures ?? [])].sort((a, b) => {
    if (a.id === "studio-poster") return -1;
    if (b.id === "studio-poster") return 1;
    return a.label.localeCompare(b.label);
  });
  const provenance =
    stack?.provenance ??
    fixtures.find((fixture) => fixture.id === fixtureId)?.provenance ??
    "recorded fixture (hand-authored)";
  const canSplit = mode === "recorded" ? fixtureId !== null : upload !== null && liveAvailable;

  async function loadSample(id: string) {
    setNotice(null);
    setExportNote(null);
    setStack(null);
    setFixtureId(id);
    try {
      const response = await fetch(`/fixtures/${id}/source.png`);
      if (!response.ok) throw new Error("Sample image is missing.");
      const blob = await response.blob();
      const file = new File([blob], `${id}.png`, { type: "image/png" });
      setUpload(await readImageFile(file));
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not load the sample.");
    }
  }

  async function acceptFile(file: File) {
    setNotice(null);
    setExportNote(null);
    setStack(null);
    setFixtureId(null);
    try {
      setUpload(await readImageFile(file));
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not read that image.");
    }
  }

  async function split() {
    if (!canSplit || busy) return;
    setBusy(true);
    setNotice(null);
    setExportNote(null);
    try {
      const payload = await postDecompose({
        mode,
        fixtureId,
        image: upload ? { mimeType: upload.mimeType, dataBase64: upload.dataBase64 } : null,
        width: upload?.width ?? null,
        height: upload?.height ?? null,
      });
      await adopt(payload);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Split failed.");
    } finally {
      setBusy(false);
    }
  }

  async function adopt(payload: DecomposeResponse) {
    const layers = await Promise.all(
      payload.layers.map(async (layer) => deskLayerFromPayload(layer, await loadImage(layer.dataUrl))),
    );
    setNotice(payload.fallback?.notice ?? null);
    setStack({
      responseMode: payload.mode,
      provenance: payload.provenance,
      width: payload.width,
      height: payload.height,
      layers,
      svg: deskSvg(payload.svg),
      overlayText: "app text overlay",
      overlayVisible: true,
      fixtureId: payload.fixtureId,
    });
  }

  function updateLayer(index: number, edit: (layer: DeskLayer) => DeskLayer) {
    setStack((current) => {
      if (!current) return current;
      return { ...current, layers: current.layers.map((layer) => (layer.index === index ? edit(layer) : layer)) };
    });
  }

  async function swapLayer(index: number, file: File) {
    try {
      const local = await readImageFile(file);
      const image = await loadImage(local.dataUrl);
      updateLayer(index, (layer) => ({ ...layer, swapImage: image }));
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not swap that layer.");
    }
  }

  async function resetLayer(index: number) {
    const current = stackRef.current?.layers.find((layer) => layer.index === index);
    if (!current) return;
    const image = await loadImage(current.sourceUrl);
    updateLayer(index, (layer) => ({
      ...layer,
      image,
      swapImage: null,
      tintOn: false,
      hex: "#1B4F9C",
      recolorLabel: null,
    }));
  }

  async function recolorLayer(index: number) {
    const current = stackRef.current;
    const layer = current?.layers.find((item) => item.index === index);
    if (!current || !layer || !upload) return;
    const shown = layer.swapImage ?? layer.image;
    const dataUrl = shown.src;
    const marker = dataUrl.indexOf(",");
    const dataBase64 = marker >= 0 ? dataUrl.slice(marker + 1) : "";
    const mimeType = mimeFromDataUrl(dataUrl, layer.mime);
    setBusy(true);
    try {
      const result = await postRecolor({
        mode,
        hex: layer.hex,
        mimeType,
        dataBase64,
        kind: layer.kind,
        width: current.width,
        height: current.height,
        fixtureId: current.fixtureId,
      });
      if (result.fallback) setNotice(result.fallback.notice);
      if (result.applied && result.dataUrl) {
        const image = await loadImage(result.dataUrl);
        updateLayer(index, (item) => ({
          ...item,
          image,
          sourceUrl: result.dataUrl ?? item.sourceUrl,
          swapImage: null,
          tintOn: false,
          recolorLabel: result.label,
          mime: result.mime ?? item.mime,
        }));
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Model recolour failed.");
    } finally {
      setBusy(false);
    }
  }

  async function svgLive() {
    const current = stackRef.current;
    if (!current || !upload) return;
    setBusy(true);
    try {
      const result = await postSvg({
        mode,
        fixtureId: current.fixtureId,
        image: { mimeType: upload.mimeType, dataBase64: upload.dataBase64 },
        width: current.width,
        height: current.height,
      });
      if (result.fallback) setNotice(result.fallback.notice);
      if (result.svg) {
        setStack((prev) => (prev ? { ...prev, svg: deskSvg(result.svg) } : prev));
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "SVG layering failed.");
    } finally {
      setBusy(false);
    }
  }

  async function exportPng(kind: "transparent" | "composite") {
    const current = stackRef.current;
    if (!current) return;
    const canvas = document.createElement("canvas");
    canvas.width = current.width;
    canvas.height = current.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const blobHolder = { url: null as string | null };
    try {
      const svgImage = await svgImageFor(current, blobHolder);
      renderStack(ctx, current.width, current.height, paintables(current, kind === "composite"), {
        includeBackground: kind === "composite",
        svg: svgImage,
        overlayText: current.overlayText,
        overlayVisible: current.overlayVisible,
      });
      const blob = await canvasToPng(canvas);
      const filename = kind === "composite" ? "layers-composite.png" : "layers-transparent.png";
      downloadBlob(blob, filename);
      const note = kind === "composite" ? "Exported stacked composite." : "Exported transparent PNG.";
      setExportNote(note);
      toast.success(note);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    } finally {
      if (blobHolder.url) URL.revokeObjectURL(blobHolder.url);
    }
  }

  function exportSvg() {
    const markup = stackRef.current?.svg?.markup;
    if (!markup) return;
    downloadBlob(new Blob([markup], { type: "image/svg+xml" }), "layers.svg");
    setExportNote("Exported SVG.");
  }

  const aspect = stack ? stack.width / stack.height : upload ? upload.width / upload.height : 0.75;

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Layer desk</p>
          <h1 className="text-xl font-semibold">Nano Banana Layers</h1>
          <p className="text-sm text-muted-foreground">
            Model <code>gemini-nano-banana-3</code>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge data-mode-label={mode}>{mode === "recorded" ? "recorded" : "live"}</Badge>
          <p className="font-mono text-xs text-muted-foreground">{status?.command ?? RUN_COMMAND}</p>
        </div>
      </header>
      {notice ? (
        <p role="status" data-notice className="bg-accent px-4 py-2 text-sm text-accent-foreground">
          {notice}
        </p>
      ) : null}
      <div className="desk px-3 py-3">
        <section className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div>
            <h2 className="text-sm font-semibold">Sample</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {fixtures.map((fixture) => (
                <li key={fixture.id}>
                  <button
                    type="button"
                    data-sample-id={fixture.id}
                    aria-pressed={fixtureId === fixture.id}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-accent ${fixtureId === fixture.id ? "border-primary bg-accent" : "border-border bg-card"}`}
                    onClick={() => void loadSample(fixture.id)}
                  >
                    <span className="block font-medium">{fixture.label}</span>
                    <span className="block text-xs text-muted-foreground">{fixture.provenance}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <label
            className={`rounded-lg border border-dashed px-3 py-4 text-sm ${dragOver ? "border-primary bg-accent" : "border-border bg-card"}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              const file = event.dataTransfer.files[0];
              if (file) void acceptFile(file);
            }}
          >
            Drop a PNG, JPEG, or WebP
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              data-action="upload"
              className="mt-2 block w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void acceptFile(file);
              }}
            />
          </label>
          <fieldset className="rounded-lg border border-border p-2">
            <legend className="px-1 text-xs">Mode</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="run-mode"
                value="recorded"
                checked={mode === "recorded"}
                onChange={() => setMode("recorded")}
              />
              recorded
            </label>
            <label className="mt-1 flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="run-mode"
                value="live"
                checked={mode === "live"}
                disabled={!liveAvailable}
                onChange={() => setMode("live")}
              />
              live
            </label>
            {liveAvailable ? null : (
              <p className="mt-1 text-xs text-muted-foreground">Live needs a server API key. Recorded is the default.</p>
            )}
          </fieldset>
          <Button type="button" data-action="split" disabled={!canSplit || busy} onClick={() => void split()}>
            {busy ? "Splitting…" : "Split into layers"}
          </Button>
          <p className="text-xs text-muted-foreground" data-provenance>
            {provenance}
          </p>
          {stack ? (
            <p className="text-xs" data-result-mode={stack.responseMode}>
              Result: {stack.responseMode}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Recorded mode replays a hand-authored fixture. Load a sample, or switch to live.
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              data-action="export-transparent"
              disabled={!stack}
              onClick={() => void exportPng("transparent")}
            >
              Transparent PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              data-action="export-composite"
              disabled={!stack}
              onClick={() => void exportPng("composite")}
            >
              Stacked composite
            </Button>
            <Button type="button" variant="outline" data-action="export-svg" disabled={!stack?.svg} onClick={exportSvg}>
              SVG
            </Button>
          </div>
          <p role="status" data-export-note className="text-sm">
            {exportNote ?? ""}
          </p>
        </section>
        <section className="flex min-h-0 flex-col items-center justify-center overflow-auto">
          <figure className="w-full">
            <div className="checker rounded-xl p-3">
              <div className="stage-frame" style={{ ["--aspect" as string]: String(aspect) }}>
                {stack ? (
                  <canvas
                    ref={canvasRef}
                    width={stack.width}
                    height={stack.height}
                    aria-label="Stacked layers on a checkerboard"
                  />
                ) : upload ? (
                  <img src={upload.dataUrl} alt={fixtures.find((item) => item.id === fixtureId)?.alt ?? "Source image"} />
                ) : (
                  <p className="px-6 py-16 text-center text-sm text-muted-foreground">Load a sample to begin.</p>
                )}
              </div>
            </div>
            <figcaption className="mt-2 text-center text-xs text-muted-foreground">
              Checkerboard shows transparency. A hex blend here is a local tint, not a model recolour.
            </figcaption>
          </figure>
        </section>
        {stack ? (
          <LayerPanel
            layers={stack.layers}
            svg={stack.svg}
            mode={mode}
            overlayText={stack.overlayText}
            overlayVisible={stack.overlayVisible}
            busy={busy}
            onVisibility={(index) => updateLayer(index, (layer) => ({ ...layer, visible: !layer.visible }))}
            onTintOn={(index, enabled) => updateLayer(index, (layer) => ({ ...layer, tintOn: enabled }))}
            onHex={(index, hex) => updateLayer(index, (layer) => ({ ...layer, hex }))}
            onSwap={(index, file) => void swapLayer(index, file)}
            onReset={(index) => void resetLayer(index)}
            onRecolor={(index) => void recolorLayer(index)}
            onSvgText={(id, text) => {
              setStack((current) => {
                if (!current?.svg) return current;
                return {
                  ...current,
                  svg: {
                    ...current.svg,
                    markup: writeSvgText(current.svg.markup, id, text),
                    texts: current.svg.texts.map((item) => (item.id === id ? { ...item, text } : item)),
                  },
                };
              });
            }}
            onSvgVisible={(visible) => {
              setStack((current) =>
                current?.svg ? { ...current, svg: { ...current.svg, visible } } : current,
              );
            }}
            onOverlayText={(overlayText) => setStack((current) => (current ? { ...current, overlayText } : current))}
            onOverlayVisible={(overlayVisible) =>
              setStack((current) => (current ? { ...current, overlayVisible } : current))
            }
            onSvgLive={() => void svgLive()}
          />
        ) : (
          <aside className="rounded-xl bg-card p-3 text-sm text-muted-foreground ring-1 ring-foreground/10">
            Split a sample to hide, tint, swap, or edit text.
          </aside>
        )}
      </div>
      <footer className="border-t border-border px-4 py-2">
        <details>
          <summary className="cursor-pointer text-sm">Publisher claims</summary>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {claims.map((claim) => (
              <figure key={claim.text} className="text-xs">
                <blockquote cite={claim.cite}>
                  <p>{claim.text}</p>
                </blockquote>
                <figcaption>
                  <cite>{claim.source}</cite> — publisher claim
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Publisher accounts: @GoogleDeepMind, @GeminiApp, @GoogleAI.
          </p>
        </details>
      </footer>
    </div>
  );
}

function paintables(stack: StackState, forceBackground: boolean): PaintableLayer[] {
  return [...stack.layers]
    .sort((a, b) => a.index - b.index)
    .map((layer) => ({
      kind: layer.kind,
      visible: forceBackground && layer.kind === "background" ? true : layer.visible,
      tint: layer.tintOn && /^#[0-9A-Fa-f]{6}$/.test(layer.hex) ? layer.hex : null,
      contain: layer.swapImage !== null,
      image: layer.swapImage ?? layer.image,
    }));
}

function mimeFromDataUrl(url: string, fallback: string): "image/png" | "image/jpeg" | "image/webp" {
  if (url.startsWith("data:image/jpeg")) return "image/jpeg";
  if (url.startsWith("data:image/webp")) return "image/webp";
  if (url.startsWith("data:image/png")) return "image/png";
  if (fallback === "image/jpeg" || fallback === "image/webp") return fallback;
  return "image/png";
}

async function svgImageFor(stack: StackState, blob: { url: string | null }): Promise<HTMLImageElement | null> {
  if (!stack.svg?.visible) return null;
  blob.url = URL.createObjectURL(new Blob([stack.svg.markup], { type: "image/svg+xml" }));
  return loadImage(blob.url);
}
