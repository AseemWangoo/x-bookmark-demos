import type { FontFile } from "./settings.ts";

export const HIGHLIGHT_STANDARD_FILE = "GeistMonoHighlight.woff2";
export const HIGHLIGHT_BLEND_FILE = "GeistMonoHighlight-Blend.woff2";
export const PLAIN_FILE = "GeistMono-Regular.woff2";

export const HIGHLIGHT_STANDARD_FAMILY = "Geist Mono Highlight";
export const HIGHLIGHT_BLEND_FAMILY = "Geist Mono Highlight Blend";
export const PLAIN_FAMILY = "Geist Mono";

export const FONT_HASHES = {
  [HIGHLIGHT_STANDARD_FILE]: "2fcf2ab476212331a9695e88a32bf18e4c73184e68dd4d70835510b15a797cb4",
  [HIGHLIGHT_BLEND_FILE]: "88b7cdae7727ee151350f99bc2a620daa514cfcd98adfaff88b2edc2cf52ac04",
  [PLAIN_FILE]: "411d3d78ef97cd251ee6ea3a1d3d73466a903b75a8eb92a927cfeca1b29e76e2",
} as const;

export function highlightFileName(fontFile: FontFile): string {
  switch (fontFile) {
    case "blend":
      return HIGHLIGHT_BLEND_FILE;
    case "standard":
      return HIGHLIGHT_STANDARD_FILE;
    default: {
      const exhaustive: never = fontFile;
      return exhaustive;
    }
  }
}

export function highlightFamily(fontFile: FontFile): string {
  switch (fontFile) {
    case "blend":
      return HIGHLIGHT_BLEND_FAMILY;
    case "standard":
      return HIGHLIGHT_STANDARD_FAMILY;
    default: {
      const exhaustive: never = fontFile;
      return exhaustive;
    }
  }
}

export function colrv1Supported(
  supports: (property: string, value: string) => boolean = defaultSupports,
): boolean {
  return supports("font-palette", "dark");
}

export function defaultFontFile(colrv1: boolean): FontFile {
  return colrv1 ? "blend" : "standard";
}

function defaultSupports(property: string, value: string): boolean {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return false;
  return CSS.supports(property, value);
}
