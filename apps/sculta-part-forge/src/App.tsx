import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Play } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Viewer } from "@/components/Viewer";
import { fetchMode, requestPipe, type ModePayload } from "@/lib/api";
import { downloadGlb, glbFilename } from "@/lib/download";
import { runPipe, watertightLabel, type RunResult } from "@/lib/engine";
import { matchDescription, type Match } from "../shared/match.ts";
import { DEFAULT_PRESET, PRESETS, type Preset } from "../shared/presets.ts";

export default function App() {
  const [description, setDescription] = useState(DEFAULT_PRESET.description);
  const [pipe, setPipe] = useState(DEFAULT_PRESET.pipe);
  const [live, setLive] = useState(false);
  const [mode, setMode] = useState<ModePayload | null>(null);
  const [running, setRunning] = useState(true);
  const [status, setStatus] = useState("Evaluating the flange preset…");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<RunResult, { ok: true }> | null>(null);
  const serial = useRef(0);

  const publish = useCallback((next: RunResult) => {
    setRunning(false);
    if (next.ok) {
      setResult(next);
      setError(null);
      const tight = watertightLabel(next.observation);
      const ms = next.observation.elapsed_ms.toFixed(1);
      setStatus(`${next.part} · engine time ${ms} ms${tight ? ` · ${tight}` : ""}`);
      return;
    }
    setResult(null);
    setError(next.error);
    setStatus("The engine rejected this pipe. The text is still editable.");
  }, []);

  const execute = useCallback(
    async (code: string) => {
      const id = ++serial.current;
      setRunning(true);
      setError(null);
      setStatus("Evaluating in the browser…");
      const next = await runPipe(code);
      if (id !== serial.current) return;
      publish(next);
    },
    [publish],
  );

  useEffect(() => {
    const id = ++serial.current;
    let cancelled = false;
    void runPipe(DEFAULT_PRESET.pipe).then((next) => {
      if (cancelled || id !== serial.current) return;
      publish(next);
    });
    return () => {
      cancelled = true;
    };
  }, [publish]);

  useEffect(() => {
    void fetchMode()
      .then(setMode)
      .catch(() => setMode(null));
  }, []);

  async function onDescribe() {
    setNote(null);
    setError(null);
    if (live) {
      setStatus("Asking the gateway for Sculta-Pipe…");
      let nextPipe: string;
      try {
        nextPipe = await requestPipe(description);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Live request failed.");
        setStatus("Live did not return a pipe. Presets still work.");
        return;
      }
      setPipe(nextPipe);
      setNote(`Live pipe from ${mode?.model ?? "the gateway"}. Run evaluates it in the browser.`);
      await execute(nextPipe);
      return;
    }
    const matched = matchDescription(description);
    switch (matched.kind) {
      case "preset":
        setPipe(matched.preset.pipe);
        setNote(`Preset fixture: ${matched.preset.title}. This is the checked pipe, not new geometry.`);
        await execute(matched.preset.pipe);
        return;
      case "ambiguous":
        setError(ambiguousMessage(matched));
        setStatus("Pick one preset.");
        return;
      case "unknown":
        setError(
          "That description is not a preset. Pick one of the four parts, or turn on Live. Nothing was generated.",
        );
        setStatus("No geometry invented.");
        return;
      default: {
        const never: never = matched;
        throw new Error(never);
      }
    }
  }

  function selectPreset(preset: Preset) {
    setDescription(preset.description);
    setPipe(preset.pipe);
    setNote(`Preset fixture: ${preset.title}.`);
    setError(null);
    void execute(preset.pipe);
  }

  const banner = bannerText(live, mode);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Sculta Part Forge</h1>
            <p className="text-sm text-muted-foreground">
              A plain-English part becomes Sculta-Pipe, then a GLB you can spin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">sculta-3d@0.4.6</Badge>
            <Badge variant="outline">GPL-3.0-or-later</Badge>
            <Badge>{live ? "Live" : "Preset"}</Badge>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-4 lg:h-[calc(100vh-5.5rem)] lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:overflow-hidden">
        <div className="flex flex-col gap-4 lg:overflow-y-auto lg:pr-1">
          <p className="text-sm text-muted-foreground" role="status">
            {banner}
          </p>
          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
              <CardDescription>Presets fill a checked pipe. Close edits of those phrases do too.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    size="sm"
                    variant={description === preset.description ? "default" : "outline"}
                    onClick={() => selectPreset(preset)}
                  >
                    {preset.title}
                  </Button>
                ))}
              </div>
              <Textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                aria-label="Part description"
                className="min-h-20"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Switch
                    id="live-mode"
                    checked={live}
                    onCheckedChange={setLive}
                    aria-label="Live mode"
                  />
                  <Label htmlFor="live-mode">Live</Label>
                </div>
                <Button type="button" variant="secondary" onClick={() => void onDescribe()} disabled={running}>
                  {live ? "Ask model" : "Match preset"}
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Sculta-Pipe</CardTitle>
              <CardDescription>Edit the script, then Run. The engine is the browser WASM build.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Textarea
                value={pipe}
                onChange={(event) => setPipe(event.target.value)}
                spellCheck={false}
                aria-label="Sculta-Pipe"
                className="min-h-40 font-mono text-xs leading-relaxed"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void execute(pipe)} disabled={running}>
                  <Play />
                  Run
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!result}
                  onClick={() => {
                    if (!result) return;
                    downloadGlb(result.glb, glbFilename(result.part));
                  }}
                >
                  <Download />
                  Download GLB
                </Button>
              </div>
              <p className="text-sm" role="status">
                {status}
              </p>
              {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
              {error ? (
                <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              {result ? (
                <p className="font-mono text-xs text-muted-foreground whitespace-pre-wrap">
                  {result.observation.text}
                </p>
              ) : null}
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            Geometry engine:{" "}
            <a className="underline" href="https://github.com/wrong-nebula/sculta">
              Sculta
            </a>{" "}
            by wrong-nebula, GPL-3.0-or-later. The license ships as LICENSE-sculta.
          </p>
        </div>
        <Viewer glb={result?.glb ?? null} />
      </main>
    </div>
  );
}

function bannerText(live: boolean, mode: ModePayload | null): string {
  if (!live) return "Preset mode. Checked pipes, no API key. sculta-3d@0.4.6, GPL-3.0-or-later.";
  if (!mode) return "Live is on. The mode endpoint has not answered yet.";
  if (!mode.live) {
    return "Live is on, but AI_GATEWAY_API_KEY is not set. Presets still run with no key.";
  }
  return `Live. ${mode.model} writes pipe text. The browser WASM still evaluates it.`;
}

function ambiguousMessage(matched: Extract<Match, { kind: "ambiguous" }>): string {
  return `That matches more than one preset (${matched.titles.join(", ")}). Pick one. Nothing was generated.`;
}
