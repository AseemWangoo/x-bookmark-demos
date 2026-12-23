import { useEffect, useMemo, useState, type KeyboardEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { buildCssSnippet } from "../shared/css.ts";
import {
  colrv1Supported,
  defaultFontFile,
  highlightFamily,
  PLAIN_FAMILY,
} from "../shared/fonts.ts";
import { PRESETS, presetById, type PresetId } from "../shared/presets.ts";
import {
  clampDpth,
  DPTH_DEFAULT,
  formatAxis,
  roundThme,
  snappingNote,
  THEME_PRESETS,
  THME_DEFAULT,
  themeStep,
  type FontFile,
  type Palette,
} from "../shared/settings.ts";

const HONESTY =
  "Approximate highlighting by the font itself: a compressed gpu-lexer model inside Geist Mono. No JavaScript tokenizer runs here. Words in prose can be colored as keywords, real keywords can be missed, and colors change with line breaks. Colors do not mean the code is valid.";

type FamilyMode = "highlight" | "plain";
type FontStatus = "loading" | "ready" | "unavailable";

export default function App() {
  const colrv1 = useMemo(() => colrv1Supported(), []);
  const [presetId, setPresetId] = useState<PresetId>("ts");
  const [drafts, setDrafts] = useState<Partial<Record<PresetId, string>>>({});
  const [familyMode, setFamilyMode] = useState<FamilyMode>("highlight");
  const [fontFile, setFontFile] = useState<FontFile>(() => defaultFontFile(colrv1Supported()));
  const [thme, setThme] = useState(THME_DEFAULT);
  const [dpth, setDpth] = useState(DPTH_DEFAULT);
  const [palette, setPalette] = useState<Palette>("light");
  const [fontStatus, setFontStatus] = useState<FontStatus>("loading");
  const [copied, setCopied] = useState(false);

  const preset = presetById(presetId);
  const source = drafts[presetId] ?? preset.source;
  const highlightUnavailable = fontStatus === "unavailable";
  const effectiveFamily: FamilyMode = highlightUnavailable ? "plain" : familyMode;
  const editorFamily =
    effectiveFamily === "plain" ? "plain" : fontFile === "blend" ? "highlight-blend" : "highlight-standard";
  const snapNote = snappingNote(thme, fontFile);
  const css = buildCssSnippet({
    fontFile,
    thme,
    dpth,
    palette,
    familyMode: effectiveFamily,
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", palette === "dark");
  }, [palette]);

  useEffect(() => {
    let cancelled = false;
    const family = highlightFamily(fontFile);
    document.fonts
      .load(`16px "${family}"`)
      .then((faces) => {
        if (cancelled) return;
        setFontStatus(faces.length > 0 ? "ready" : "unavailable");
      })
      .catch(() => {
        if (!cancelled) setFontStatus("unavailable");
      });
    document.fonts.load(`16px "${PLAIN_FAMILY}"`).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [fontFile]);

  function updateSource(next: string) {
    setDrafts((current) => ({ ...current, [presetId]: next }));
  }

  function resetPreset() {
    setDrafts((current) => {
      const next = { ...current };
      delete next[presetId];
      return next;
    });
  }

  function onThemeChange(value: number) {
    setThme(roundThme(value, fontFile));
  }

  function onFontFileChange(next: FontFile) {
    setFontFile(next);
    setThme((current) => roundThme(current, next));
  }

  async function copyCss() {
    try {
      await navigator.clipboard.writeText(css);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  function onEditorKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const next = `${source.slice(0, start)}  ${source.slice(end)}`;
    updateSource(next);
    requestAnimationFrame(() => {
      target.selectionStart = start + 2;
      target.selectionEnd = start + 2;
    });
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 md:px-6">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Geist Mono Highlight Lab</h1>
            <Badge variant="secondary">font-only highlighting</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Run locally:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">
              cd apps/geist-mono-highlight-lab && bun install && bun run dev
            </code>
          </p>
          <p className="text-sm">
            Font and lexer by Shu Ding (Vercel), based on Geist Mono and gpu-lexer.{" "}
            <a className="underline underline-offset-2" href="https://geist-mono-highlight.vercel.app">
              Live site
            </a>
            {" · "}
            <a
              className="underline underline-offset-2"
              href="https://x.com/shuding/status/2135014212271550877"
            >
              Launch post
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/fonts/OFL.txt">
              OFL.txt
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/fonts/LICENSE-gpu-lexer.txt">
              LICENSE-gpu-lexer.txt
            </a>
          </p>
          <p className="text-sm text-muted-foreground">
            Unofficial demo, not affiliated with or endorsed by Shu Ding or Vercel.
          </p>
        </header>

        <p className="rounded-lg border border-border bg-card px-3 py-2 text-sm" data-honesty>
          {HONESTY}
        </p>

        {highlightUnavailable ? (
          <p className="rounded-lg border border-destructive/40 bg-card px-3 py-2 text-sm" data-font-status>
            Highlight font unavailable, showing plain text
          </p>
        ) : null}

        {!colrv1 ? (
          <p className="rounded-lg border border-border bg-card px-3 py-2 text-sm" data-colrv1-note>
            COLRv1 is not supported here. Using the standard WOFF2, which snaps to the nearest theme preset.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={presetId} onValueChange={(value) => setPresetId(value as PresetId)}>
            <TabsList className="h-auto flex-wrap">
              {PRESETS.map((item) => (
                <TabsTrigger key={item.id} value={item.id} className="px-2.5">
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Button type="button" variant="outline" onClick={resetPreset} data-reset>
            Reset
          </Button>
        </div>

        {preset.note ? (
          <p className="text-sm text-muted-foreground" data-prose-note>
            {preset.note}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{preset.filename}</p>
        )}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.85fr)]">
          <div className="flex min-w-0 flex-col gap-3">
          <Card className="overflow-hidden">
            <CardHeader className="border-b py-3">
              <CardTitle>Editor</CardTitle>
              <CardDescription>
                Native textarea. Colors come from the font, not from JavaScript.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <textarea
                data-editor
                className="lab-editor min-h-[18rem] w-full resize-y bg-transparent px-4 py-3 outline-none"
                data-family={editorFamily}
                data-palette={palette}
                spellCheck={false}
                value={source}
                onChange={(event) => updateSource(event.target.value)}
                onKeyDown={onEditorKeyDown}
                style={{
                  fontKerning: "none",
                  tabSize: 2,
                  fontVariationSettings:
                    effectiveFamily === "highlight"
                      ? `"THME" ${formatAxis(thme)}, "DPTH" ${dpth}`
                      : undefined,
                  fontPalette:
                    effectiveFamily === "highlight" && palette !== "custom" ? palette : undefined,
                }}
              />
            </CardContent>
          </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 py-3">
            <div>
              <CardTitle>CSS</CardTitle>
              <CardDescription>Live snippet for the current font file, axes, and palette.</CardDescription>
            </div>
            <Button type="button" onClick={copyCss} data-copy-css>
              {copied ? "Copied" : "Copy CSS"}
            </Button>
          </CardHeader>
          <CardContent>
            <pre
              data-css
              className="max-h-40 overflow-auto rounded-lg bg-muted p-3 text-xs leading-5"
              style={{ fontFamily: '"Geist Mono", monospace', fontKerning: "none" }}
            >
              {css}
            </pre>
          </CardContent>
        </Card>
          </div>

          <div className="flex flex-col gap-3">
            <Card>
              <CardHeader>
                <CardTitle>Font</CardTitle>
                <CardDescription>Same text and size for both families.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={familyMode}
                  onValueChange={(value) => {
                    if (value === "highlight" || value === "plain") setFamilyMode(value);
                  }}
                  disabled={highlightUnavailable}
                >
                  <ToggleGroupItem value="highlight">Geist Mono Highlight</ToggleGroupItem>
                  <ToggleGroupItem value="plain">plain Geist Mono</ToggleGroupItem>
                </ToggleGroup>

                <div className="flex flex-col gap-2">
                  <Label>Highlight file</Label>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={fontFile}
                    onValueChange={(value) => {
                      if (value === "blend" || value === "standard") onFontFileChange(value);
                    }}
                  >
                    <ToggleGroupItem value="blend" disabled={!colrv1}>
                      Blend
                    </ToggleGroupItem>
                    <ToggleGroupItem value="standard">standard</ToggleGroupItem>
                  </ToggleGroup>
                  <p className="text-xs text-muted-foreground">
                    The font&apos;s own THME default is 1. Blend supports fractional THME.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Axes</CardTitle>
                <CardDescription>
                  THME {formatAxis(thme)} · DPTH {dpth}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="thme">THME</Label>
                  <Slider
                    id="thme"
                    min={0}
                    max={6}
                    step={themeStep(fontFile)}
                    value={[thme]}
                    onValueChange={(value) => onThemeChange(value[0] ?? THME_DEFAULT)}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {THEME_PRESETS.map((item) => (
                      <Button
                        key={item.value}
                        type="button"
                        size="sm"
                        variant={thme === item.value ? "default" : "outline"}
                        onClick={() => setThme(item.value)}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                  {snapNote ? (
                    <p className="text-xs text-muted-foreground" data-snap-note>
                      {snapNote}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="dpth">DPTH</Label>
                  <Slider
                    id="dpth"
                    min={0}
                    max={100}
                    step={1}
                    value={[dpth]}
                    onValueChange={(value) => setDpth(clampDpth(value[0] ?? DPTH_DEFAULT))}
                  />
                  <p className="text-xs text-muted-foreground">
                    Starts at 100 to match the recommended CSS. The font default is 0.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="palette">Dark palette</Label>
                  <Switch
                    id="palette"
                    checked={palette === "dark"}
                    onCheckedChange={(checked) => setPalette(checked ? "dark" : "light")}
                  />
                </div>
                <Button
                  type="button"
                  variant={palette === "custom" ? "default" : "outline"}
                  onClick={() => setPalette(palette === "custom" ? "light" : "custom")}
                >
                  Custom palette
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
