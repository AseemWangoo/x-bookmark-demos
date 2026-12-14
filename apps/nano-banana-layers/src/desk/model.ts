import type { LayerKind, LayerPayload, SvgPayload } from "../../shared/types.ts";

export type DeskLayer = {
  index: number;
  name: string;
  mime: string;
  kind: LayerKind;
  sourceUrl: string;
  image: HTMLImageElement;
  swapImage: HTMLImageElement | null;
  tintOn: boolean;
  hex: string;
  visible: boolean;
  recolorLabel: string | null;
};

export type DeskSvg = {
  markup: string;
  visible: boolean;
  provenance: string;
  texts: { id: string; text: string }[];
};

export function deskLayerFromPayload(layer: LayerPayload, image: HTMLImageElement): DeskLayer {
  return {
    index: layer.index,
    name: layer.name,
    mime: layer.mime,
    kind: layer.kind,
    sourceUrl: layer.dataUrl,
    image,
    swapImage: null,
    tintOn: false,
    hex: "#1B4F9C",
    visible: true,
    recolorLabel: null,
  };
}

export function deskSvg(svg: SvgPayload | null): DeskSvg | null {
  if (!svg) return null;
  return {
    markup: svg.markup,
    visible: true,
    provenance: svg.provenance,
    texts: svg.texts.map((text) => ({ id: text.id, text: text.text })),
  };
}

export function kindLabel(kind: LayerKind): string {
  switch (kind) {
    case "background":
      return "Background";
    case "foreground":
      return "Foreground";
    case "text-raster":
      return "Raster text";
    default: {
      const neverKind: never = kind;
      return neverKind;
    }
  }
}
