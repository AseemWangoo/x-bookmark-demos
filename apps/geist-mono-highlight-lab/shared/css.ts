import { highlightFamily, highlightFileName } from "./fonts.ts";
import { clampDpth, clampThme, formatAxis, type FontFile, type Palette } from "./settings.ts";

export type CssSettings = {
  fontFile: FontFile;
  thme: number;
  dpth: number;
  palette: Palette;
  familyMode: "highlight" | "plain";
};

export function paletteValue(palette: Palette): string {
  switch (palette) {
    case "light":
      return "light";
    case "dark":
      return "dark";
    case "custom":
      return "--lab-custom";
    default: {
      const exhaustive: never = palette;
      return exhaustive;
    }
  }
}

export function buildCssSnippet(settings: CssSettings): string {
  const thme = formatAxis(clampThme(settings.thme));
  const dpth = String(clampDpth(settings.dpth));
  const palette = paletteValue(settings.palette);
  const file = highlightFileName(settings.fontFile);
  const highlight = highlightFamily(settings.fontFile);
  const family =
    settings.familyMode === "plain" ? `"Geist Mono", monospace` : `"${highlight}", monospace`;

  const paletteBlock =
    settings.palette === "custom"
      ? `
@font-palette-values --lab-custom {
  font-family: "${highlight}";
  base-palette: 0;
  override-colors: 0 #ff0000, 3 #00aa00;
}
`
      : "";

  return `@font-face {
  font-family: "${highlight}";
  src: url("./${file}") format("woff2");
}
${paletteBlock}
pre, code, textarea {
  font-family: ${family};
  font-kerning: none;
  font-variation-settings: "THME" ${thme}, "DPTH" ${dpth};
  font-palette: ${palette};
}
`;
}
