import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import bloodSource from "../blood/htmlx/lib.blood?raw";
import jsSource from "./extract/extract.ts?raw";
import { compareLine, runArenaBench, type BenchResult } from "./bench/run.ts";
import { formatMs } from "./bench/stats.ts";
import { parseExtractOutput } from "./extract/extract.ts";
import {
  BLOOD_VERSION,
  CLAIM_FIRECRAWL,
  CLAIM_TAGLINE,
  CLAIM_WASM_SIZE,
  CLAIMS_TITLE,
  CREDIT_LINE,
  MEASURED_LABEL,
  TIMING_METHOD,
  TOKENIZER_NOTE,
  UNOFFICIAL_LINE,
  WASM_BYTES,
  WASM_SHA256,
} from "./lib/labels.ts";
import { SAMPLES } from "./lib/samples.ts";
import {
  fetchAndLoadHtmlx,
  instantiateHtmlx,
  WasmTrapError,
  type HtmlxRunner,
} from "./wasm/load.ts";

async function gzipSize(bytes: Uint8Array): Promise<number | null> {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const buf = await new Response(stream).arrayBuffer();
  return buf.byteLength;
}

export default function App() {
  const [sampleId, setSampleId] = useState(SAMPLES[0]!.id);
  const [html, setHtml] = useState("");
  const [status, setStatus] = useState("Loading Blood wasm…");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [runner, setRunner] = useState<HtmlxRunner | null>(null);
  const [module, setModule] = useState<WebAssembly.Module | null>(null);
  const [wasmBytes, setWasmBytes] = useState(WASM_BYTES);
  const [gzipBytes, setGzipBytes] = useState<number | null>(null);
  const [result, setResult] = useState<BenchResult | null>(null);
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await fetchAndLoadHtmlx("/htmlx.wasm");
        if (cancelled) return;
        setRunner(loaded.runner);
        setModule(loaded.module);
        setWasmBytes(loaded.bytes.byteLength);
        setGzipBytes(await gzipSize(loaded.bytes));
        const first = SAMPLES[0]!;
        const res = await fetch(first.path);
        const text = await res.text();
        if (cancelled) return;
        setHtml(text);
        setStatus("Ready. Pick a sample or paste HTML, then run.");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStatus("Failed to load.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSample(id: string): Promise<void> {
    setSampleId(id);
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    const res = await fetch(sample.path);
    setHtml(await res.text());
    setResult(null);
    setStatus(`Loaded ${sample.label}.`);
  }

  async function ensureRunner(): Promise<HtmlxRunner> {
    if (runner) return runner;
    if (!module) throw new Error("Blood wasm is not loaded");
    const next = await instantiateHtmlx(module);
    setRunner(next);
    return next;
  }

  async function onRun(): Promise<void> {
    setBusy(true);
    setError(null);
    setStatus("Running Blood wasm and JS…");
    try {
      const active = await ensureRunner();
      const bench = runArenaBench(html, active);
      setResult(bench);
      setStatus("Done.");
    } catch (err) {
      if (err instanceof WasmTrapError) {
        setRunner(null);
        try {
          if (module) setRunner(await instantiateHtmlx(module));
        } catch {
          /* keep the trap error */
        }
      }
      setError(err instanceof Error ? err.message : String(err));
      setStatus("Run failed.");
    } finally {
      setBusy(false);
    }
  }

  const summary = useMemo(() => {
    if (!result) return null;
    try {
      return parseExtractOutput(result.bloodOutput);
    } catch {
      return null;
    }
  }, [result]);

  return (
    <div className="arena">
      <header className="arena-header">
        <div>
          <h1>Blood WASM Arena</h1>
          <p className="muted">
            Parse one HTML page into words and links twice in the browser: Blood compiled to
            WebAssembly, and a plain JavaScript port of the same algorithm.
          </p>
        </div>
        <div className="badges">
          <Badge variant="secondary">Blood {BLOOD_VERSION}</Badge>
          <Badge variant="outline">{wasmBytes.toLocaleString()} byte wasm</Badge>
          <Badge variant="outline">zero imports</Badge>
        </div>
      </header>

      <p className="note">{TOKENIZER_NOTE}</p>
      <p className="mono muted sha">htmlx.wasm sha256 {WASM_SHA256}</p>

      <Card>
        <CardHeader>
          <CardTitle>Input</CardTitle>
        </CardHeader>
        <CardContent className="input-grid">
          <div className="controls">
            <div className="field">
              <Label htmlFor="sample">Sample page</Label>
              <Select
                value={sampleId}
                onValueChange={(id) => {
                  if (id === "custom") return;
                  void onSample(id);
                }}
              >
                <SelectTrigger id="sample" data-testid="sample-select" className="w-[260px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SAMPLES.map((sample) => (
                    <SelectItem key={sample.id} value={sample.id}>
                      {sample.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Custom paste</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button data-testid="run" onClick={() => void onRun()} disabled={busy || !runner}>
              {busy ? "Running…" : "Run both"}
            </Button>
            <span className="muted" data-testid="status">
              {status}
            </span>
          </div>
          <Textarea
            data-testid="html-input"
            value={html}
            onChange={(e) => {
              setHtml(e.target.value);
              setSampleId("custom");
              setResult(null);
            }}
            spellCheck={false}
            className="html-box"
          />
        </CardContent>
      </Card>

      {error ? <p className="error">{error}</p> : null}

      <section className="timings" data-testid="timings">
        <Card>
          <CardHeader>
            <CardTitle>Blood wasm</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="kicker">{MEASURED_LABEL}</p>
            {result ? (
              <>
                <p className="metric" data-testid="blood-median">
                  median {formatMs(result.blood.median)}
                </p>
                <p className="muted">
                  min {formatMs(result.blood.min)} · max {formatMs(result.blood.max)}
                </p>
              </>
            ) : (
              <p className="muted">Run to measure.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>JavaScript port</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="kicker">{MEASURED_LABEL}</p>
            {result ? (
              <>
                <p className="metric" data-testid="js-median">
                  median {formatMs(result.js.median)}
                </p>
                <p className="muted">
                  min {formatMs(result.js.min)} · max {formatMs(result.js.max)}
                </p>
              </>
            ) : (
              <p className="muted">Run to measure.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Output check</CardTitle>
          </CardHeader>
          <CardContent>
            {result ? (
              <p
                className={result.identical ? "ok" : "error"}
                data-testid="parity"
              >
                {result.identical ? "identical output" : "outputs differ"}
              </p>
            ) : (
              <p className="muted">Checked on every run.</p>
            )}
            {summary ? (
              <p className="muted" data-testid="counts">
                {summary.words.length} {summary.words.length === 1 ? "word" : "words"} ·{" "}
                {summary.links.length} {summary.links.length === 1 ? "link" : "links"}
              </p>
            ) : null}
            {result ? <p className="compare">{compareLine(result.blood.median, result.js.median)}</p> : null}
          </CardContent>
        </Card>
      </section>

      <p className="muted measure" data-testid="measure-note">
        {MEASURED_LABEL}. {result ? `${result.measuredBatches} measured runs` : "15 measured runs"} after{" "}
        {result ? result.warmupBatches : 3} warm-up batches
        {result ? ` · ${result.batchIters} calls per batch` : ""}. User agent: {userAgent}
      </p>
      <p className="muted">{TIMING_METHOD}</p>
      <p className="muted">
        htmlx.wasm is {wasmBytes} bytes
        {gzipBytes != null ? ` (${gzipBytes} bytes gzip)` : ""}. Instantiated with
        WebAssembly.instantiate(module, empty imports) and no JS glue.
      </p>

      <section className="results">
        <Card>
          <CardHeader>
            <CardTitle>Words and links</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="output" data-testid="output">
              {result ? result.bloodOutput : "Run to see extractor output."}
            </pre>
          </CardContent>
        </Card>
      </section>

      <section className="sources" data-testid="sources">
        <Card>
          <CardHeader>
            <CardTitle>Blood source</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="source">{bloodSource}</pre>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>JavaScript source</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="source">{jsSource}</pre>
          </CardContent>
        </Card>
      </section>

      <Card className="claims">
        <CardHeader>
          <CardTitle>{CLAIMS_TITLE}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul>
            <li>{CLAIM_TAGLINE}</li>
            <li>{CLAIM_WASM_SIZE}</li>
            <li>{CLAIM_FIRECRAWL}</li>
          </ul>
        </CardContent>
      </Card>

      <footer className="muted">
        {CREDIT_LINE} {UNOFFICIAL_LINE}
      </footer>
    </div>
  );
}
