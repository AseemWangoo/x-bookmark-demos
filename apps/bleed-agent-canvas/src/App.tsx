import { useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXAMPLE_BRIEF } from "../shared/bleed.ts";
import {
  CLAIM_DESIGN_RULES,
  CLAIM_EDITOR_SIZE,
  CLAIMS_BOX_TITLE,
  COUNTED_TOOLS_LINE,
  CREDIT_LINE,
  PINNED_VERSION_LINE,
  RUN_COMMAND,
  UNOFFICIAL_LINE,
  liveBadge,
  rendererLabel,
} from "../shared/labels.ts";
import type { ModeResponse, RunEvent, ToolCallEvent, ToolResultEvent } from "../shared/types.ts";
import { fetchMode, runCanvas } from "./lib/api.ts";

type LogRow = {
  call: ToolCallEvent;
  result?: ToolResultEvent;
};

const CHIPS = [
  EXAMPLE_BRIEF,
  "landing page for a neighborhood bakery",
  "mobile settings screen for a notes app",
];

export default function App() {
  const [mode, setMode] = useState<ModeResponse | null>(null);
  const [brief, setBrief] = useState(EXAMPLE_BRIEF);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Ready.");
  const [error, setError] = useState<string | null>(null);
  const [runLabel, setRunLabel] = useState<string | null>(null);
  const [rows, setRows] = useState<LogRow[]>([]);
  const [png, setPng] = useState<string | null>(null);
  const [renderer, setRenderer] = useState<string | null>(null);
  const [html, setHtml] = useState("");
  const [reactCode, setReactCode] = useState("");
  const [standaloneHtml, setStandaloneHtml] = useState("");
  const [downloadPath, setDownloadPath] = useState<string | null>(null);
  const [tab, setTab] = useState("preview");
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(0.36);

  useEffect(() => {
    void fetchMode()
      .then((payload) => {
        setMode(payload);
        setBrief(payload.fixture.brief || EXAMPLE_BRIEF);
        setStatus(
          payload.mode === "live"
            ? `Live runs available · ${liveBadge(payload.model ?? "model")}`
            : `No OpenAI key · ${payload.fixture.label}`,
        );
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const badge = useMemo(() => {
    if (runLabel) return runLabel;
    if (!mode) return "Loading";
    if (mode.mode === "live" && mode.model) return liveBadge(mode.model);
    return mode.fixture.label;
  }, [mode, runLabel]);

  async function start(replay: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    setRows([]);
    setPng(null);
    setRenderer(null);
    setHtml("");
    setReactCode("");
    setStandaloneHtml("");
    setDownloadPath(null);
    setTab("preview");
    setStatus(replay ? "Replaying labeled fixture…" : "Live run through local bleed mcp…");
    try {
      await runCanvas(brief, replay, (event: RunEvent) => {
        switch (event.type) {
          case "start":
            setRunLabel(event.mode === "replay" ? `${event.label} · replay` : event.label);
            setStatus(event.mode === "replay" ? "Replay in progress" : "Live agent running");
            break;
          case "tool_call":
            setRows((current) => [...current, { call: event }]);
            break;
          case "tool_result":
            setRows((current) =>
              current.map((row) => (row.call.index === event.index ? { ...row, result: event } : row)),
            );
            if (event.renderer) setRenderer(event.renderer);
            break;
          case "render":
            setPng(event.pngDataUrl);
            setRenderer(event.renderer);
            break;
          case "export":
            setHtml(event.html);
            setReactCode(event.react);
            setStandaloneHtml(event.standaloneHtml);
            break;
          case "bleed":
            setDownloadPath(event.downloadPath);
            break;
          case "done":
            setRunLabel(event.label.includes("replay") ? event.label : event.label);
            setStatus("Done.");
            break;
          case "error":
            setError(event.message);
            break;
          default: {
            const exhaustive: never = event;
            throw new Error(`Unhandled event ${String(exhaustive)}`);
          }
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("Failed.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: "end" });
  }, [rows]);

  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const update = () => {
      const width = node.clientWidth || 420;
      setPreviewScale(Math.min(1, width / 1200));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [tab, standaloneHtml]);

  const liveAvailable = mode?.mode === "live";

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Bleed Agent Canvas</h1>
        <p className="muted">
          Type a one-line brief. An agent drives local <span className="mono">bleed mcp</span> and the
          server asks Bleed for the PNG, HTML, React, and <span className="mono">.bleed</span> file.
        </p>
        <div className="header-meta">
          <Badge data-badge="mode">{badge}</Badge>
          <Badge variant="outline">{PINNED_VERSION_LINE}</Badge>
          <Badge variant="outline">{rendererLabel(renderer ?? mode?.fixture.renderer)}</Badge>
          <span className="muted mono">{RUN_COMMAND}</span>
        </div>
        <p className="muted">
          {CREDIT_LINE} {UNOFFICIAL_LINE}
        </p>
        {mode?.bleed.message ? <p className="error">{mode.bleed.message}</p> : null}
        {mode && !mode.chrome ? (
          <p className="muted">Chrome was not found. Bleed will fall back to the CPU renderer if a live run starts.</p>
        ) : null}
      </header>

      <div className="controls">
        <Input
          data-brief="input"
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          placeholder={EXAMPLE_BRIEF}
          disabled={busy}
        />
        {liveAvailable ? (
          <Button data-run="live" disabled={busy} onClick={() => void start(false)}>
            Run live
          </Button>
        ) : null}
        <Button data-run="replay" variant={liveAvailable ? "outline" : "default"} disabled={busy} onClick={() => void start(true)}>
          Replay fixture
        </Button>
        <span className="muted" data-status={busy ? "running" : "idle"}>
          {status}
        </span>
      </div>
      <div className="chips">
        {CHIPS.map((chip) => (
          <Button key={chip} size="sm" variant="secondary" disabled={busy} onClick={() => setBrief(chip)}>
            {chip}
          </Button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}

      <div className="workspace">
        <Card className="pane" data-pane="log">
          <CardHeader>
            <CardTitle>MCP tool-call log</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="log-scroll">
              {rows.length === 0 ? <p className="muted" style={{ padding: 12 }}>Tool calls stream here.</p> : null}
              {rows.map((row) => (
                <div className="log-item" key={row.call.index} data-tool={row.call.name}>
                  <div>
                    <strong>
                      {row.call.index}. {row.call.name}
                    </strong>{" "}
                    <span className="muted">{row.call.source}</span>
                    {row.result ? <span className="muted"> · {row.result.durationMs} ms</span> : <span className="muted"> · running</span>}
                  </div>
                  <details>
                    <summary className="muted">arguments</summary>
                    <pre className="mono">{JSON.stringify(row.call.args, null, 2)}</pre>
                  </details>
                  {row.result ? <div className="muted">{row.result.summary}</div> : null}
                  {row.result?.imageDataUrl ? <img className="thumb" alt={`${row.call.name} render`} src={row.result.imageDataUrl} /> : null}
                </div>
              ))}
              <div ref={logEndRef} />
            </ScrollArea>
          </CardContent>
        </Card>

        <Card className="pane" data-pane="render">
          <CardHeader>
            <CardTitle>Bleed PNG render</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="render-frame">
              {png ? <img alt="Bleed render" src={png} /> : <p className="muted" style={{ padding: 16 }}>The PNG appears after the run.</p>}
            </div>
            {downloadPath ? (
              <p>
                <a data-download="bleed" href={downloadPath}>
                  Download .bleed
                </a>
              </p>
            ) : (
              <p className="muted">The .bleed download appears after the run.</p>
            )}
          </CardContent>
        </Card>

        <Card className="pane" data-pane="export">
          <CardHeader>
            <CardTitle>Bleed HTML export</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="preview">Preview</TabsTrigger>
                <TabsTrigger value="html">HTML</TabsTrigger>
                <TabsTrigger value="react">React</TabsTrigger>
              </TabsList>
              <TabsContent value="preview" forceMount className="data-[state=inactive]:hidden">
                <div className="preview-frame" ref={previewRef}>
                  {standaloneHtml ? (
                    <iframe
                      title="Bleed standalone HTML export"
                      sandbox=""
                      srcDoc={standaloneHtml}
                      style={{
                        width: 1200,
                        height: 800,
                        transform: `scale(${previewScale})`,
                        transformOrigin: "top left",
                      }}
                    />
                  ) : (
                    <p className="muted" style={{ padding: 16 }}>Standalone HTML preview loads here.</p>
                  )}
                </div>
              </TabsContent>
              <TabsContent value="html">
                <pre className="code-block">{html || "HTML export appears after the run."}</pre>
                <Button size="sm" variant="outline" disabled={!html} onClick={() => void navigator.clipboard.writeText(html)}>
                  Copy HTML
                </Button>
              </TabsContent>
              <TabsContent value="react">
                <pre className="code-block">{reactCode || "React export appears after the run."}</pre>
                <Button size="sm" variant="outline" disabled={!reactCode} onClick={() => void navigator.clipboard.writeText(reactCode)}>
                  Copy React
                </Button>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      <Card className="claims" data-pane="claims">
        <CardHeader>
          <CardTitle>{CLAIMS_BOX_TITLE}</CardTitle>
        </CardHeader>
        <CardContent>
          <p>{CLAIM_EDITOR_SIZE}</p>
          <p>{CLAIM_DESIGN_RULES}</p>
          <p className="muted">{COUNTED_TOOLS_LINE}</p>
        </CardContent>
      </Card>
    </div>
  );
}
