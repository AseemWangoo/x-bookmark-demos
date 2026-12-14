import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { RunMode } from "../../shared/types.ts";
import { kindLabel, type DeskLayer, type DeskSvg } from "./model.ts";

type LayerPanelProps = {
  layers: DeskLayer[];
  svg: DeskSvg | null;
  mode: RunMode;
  overlayText: string;
  overlayVisible: boolean;
  busy: boolean;
  onVisibility: (index: number) => void;
  onTintOn: (index: number, enabled: boolean) => void;
  onHex: (index: number, hex: string) => void;
  onSwap: (index: number, file: File) => void;
  onReset: (index: number) => void;
  onRecolor: (index: number) => void;
  onSvgText: (id: string, text: string) => void;
  onSvgVisible: (visible: boolean) => void;
  onOverlayText: (text: string) => void;
  onOverlayVisible: (visible: boolean) => void;
  onSvgLive: () => void;
};

export function LayerPanel(props: LayerPanelProps) {
  const frontFirst = [...props.layers].sort((a, b) => b.index - a.index);
  return (
    <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-semibold">Layers</h2>
        <p className="text-xs text-muted-foreground">Top of the list is in front. Local tint is a browser blend on the layer alpha.</p>
      </div>
      <ol className="flex flex-col gap-2">
        {frontFirst.map((layer) => (
          <li key={layer.index} className="rounded-lg border border-border p-2" data-layer-index={layer.index}>
            <div className="flex items-center gap-2">
              <img
                src={layer.swapImage?.src ?? layer.image.src}
                alt=""
                width={40}
                height={40}
                className="checker size-10 rounded object-contain"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{layer.name}</p>
                <p className="text-xs text-muted-foreground">
                  {kindLabel(layer.kind)} · z {layer.index}
                  {layer.recolorLabel ? ` · ${layer.recolorLabel}` : ""}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={layer.visible ? "outline" : "secondary"}
                aria-pressed={!layer.visible}
                data-action="visibility"
                data-layer-index={layer.index}
                onClick={() => props.onVisibility(layer.index)}
              >
                {layer.visible ? "Hide" : "Show"}
              </Button>
            </div>
            {layer.kind === "text-raster" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Raster text is pixels. Hide, local tint, or swap. Text is not editable.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={layer.tintOn}
                  data-action="local-tint"
                  data-layer-index={layer.index}
                  onChange={(event) => props.onTintOn(layer.index, event.target.checked)}
                />
                local tint
              </label>
              <input
                type="color"
                value={fullHex(layer.hex)}
                aria-label={`local tint colour for ${layer.name}`}
                data-action="tint-color"
                data-layer-index={layer.index}
                className="size-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                onChange={(event) => props.onHex(layer.index, event.target.value)}
              />
              <Input
                value={layer.hex}
                spellCheck={false}
                maxLength={7}
                aria-label={`local tint hex for ${layer.name}`}
                data-action="tint-hex"
                data-layer-index={layer.index}
                data-tint-value={layer.tintOn ? layer.hex : ""}
                className="w-24 font-mono"
                onChange={(event) => props.onHex(layer.index, normalizeHex(event.target.value))}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="text-xs">
                local swap
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  data-action="swap"
                  data-layer-index={layer.index}
                  className="mt-1 block w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs file:text-secondary-foreground"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) props.onSwap(layer.index, file);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => props.onReset(layer.index)}>
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-action="model-recolor"
                data-layer-index={layer.index}
                disabled={props.mode !== "live" || props.busy || !fullHexOrNull(layer.hex)}
                onClick={() => props.onRecolor(layer.index)}
              >
                Model recolour (live)
              </Button>
            </div>
          </li>
        ))}
      </ol>
      {props.svg ? (
        <section className="rounded-lg border border-border p-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">SVG text</h3>
            <Badge variant="outline">{props.svg.provenance}</Badge>
          </div>
          <label className="mt-2 flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={props.svg.visible}
              onChange={(event) => props.onSvgVisible(event.target.checked)}
            />
            Show SVG text
          </label>
          <div className="mt-2 flex flex-col gap-2">
            {props.svg.texts.map((text) => (
              <label key={text.id} className="text-xs">
                {text.id}
                <Input
                  value={text.text}
                  data-svg-text={text.id}
                  className="mt-1"
                  onChange={(event) => props.onSvgText(text.id, event.target.value)}
                />
              </label>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            data-action="svg-live"
            disabled={props.mode !== "live" || props.busy}
            onClick={props.onSvgLive}
          >
            SVG layering (live)
          </Button>
        </section>
      ) : null}
      <section className="rounded-lg border border-border p-2">
        <h3 className="text-sm font-medium">app text overlay</h3>
        <p className="text-xs text-muted-foreground">Drawn by this app. It is not model text.</p>
        <label className="mt-2 flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={props.overlayVisible}
            data-action="overlay-visible"
            onChange={(event) => props.onOverlayVisible(event.target.checked)}
          />
          Show app text overlay
        </label>
        <Input
          value={props.overlayText}
          data-action="overlay-text"
          className="mt-2"
          aria-label="app text overlay"
          onChange={(event) => props.onOverlayText(event.target.value)}
        />
      </section>
    </aside>
  );
}

function fullHex(value: string): string {
  return fullHexOrNull(value) ?? "#1B4F9C";
}

function fullHexOrNull(value: string): string | null {
  return /^#[0-9A-Fa-f]{6}$/.test(value) ? value : null;
}

function normalizeHex(value: string): string {
  const cleaned = value.startsWith("#") ? value : `#${value}`;
  return /^#[0-9A-Fa-f]{0,6}$/.test(cleaned) ? cleaned : "#";
}
