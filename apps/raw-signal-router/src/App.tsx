import { useCallback, useEffect, useMemo, useState } from "react";
import { AudioLines, FileText, ImageIcon, Layers, Play, Video } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mapMime, mimeFromName, type BlockType } from "../shared/mime.ts";
import { QUEUES, type Queue } from "../shared/questions.ts";
import type { DecideHit, RunMode, SampleMeta, StatusPayload } from "../shared/types.ts";
import { fetchStatus, postDecide } from "./lib/api.ts";
import { fileToBase64, formatMs, formatScore, formatUsd } from "./lib/format.ts";

type DeskFile = {
  id: string;
  name: string;
  mime: string;
  title: string;
  note: string;
  sample: string | null;
  previewUrl: string;
  blob: File | null;
  blockType: BlockType;
};

const LANE_LABEL: Record<Queue, string> = {
  billing: "Billing",
  bug: "Bug",
  sales: "Sales",
  spam: "Spam",
};

export default function App() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [mode, setMode] = useState<RunMode>("recorded");
  const [files, setFiles] = useState<DeskFile[]>([]);
  const [results, setResults] = useState<Record<string, DecideHit>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    fetchStatus()
      .then(setStatus)
      .catch((error: unknown) => {
        setBootError(error instanceof Error ? error.message : "Could not reach the desk.");
      });
  }, []);

  const selected = files.find((file) => file.id === selectedId) ?? null;
  const selectedHit = selected ? results[selected.id] : undefined;

  const totals = useMemo(() => summarize(Object.values(results)), [results]);
  const counts = useMemo(() => countQueues(Object.values(results)), [results]);

  const loadSamples = useCallback(() => {
    if (!status) return;
    const next = status.samples.map((sample) => sampleFile(sample));
    setFiles(next);
    setResults({});
    setErrors({});
    setSelectedId(next[0]?.id ?? null);
    setBanner(null);
    setProgress({ done: 0, total: 0 });
  }, [status]);

  const onDrop = useCallback((list: FileList | File[]) => {
    const added: DeskFile[] = [];
    const rejected: string[] = [];
    for (const file of list) {
      const mime = file.type || mimeFromName(file.name) || "";
      const mapped = mapMime(mime);
      if (!mapped) {
        rejected.push(file.name);
        continue;
      }
      added.push({
        id: `drop-${file.name}-${file.size}-${file.lastModified}`,
        name: file.name,
        mime: mapped.mimeType,
        title: file.name,
        note: "Dropped file. Recorded mode only replays bundled samples.",
        sample: null,
        previewUrl: URL.createObjectURL(file),
        blob: file,
        blockType: mapped.block,
      });
    }
    if (added.length === 0 && rejected.length > 0) {
      setBanner(`Skipped ${rejected.join(", ")}. Use audio, PDF, image, or video.`);
      return;
    }
    setFiles((current) => [...current, ...added]);
    setSelectedId((current) => current ?? added[0]?.id ?? null);
    if (rejected.length > 0) setBanner(`Skipped ${rejected.join(", ")}.`);
  }, []);

  const runFiles = useCallback(
    async (targets: DeskFile[]) => {
      if (!status || targets.length === 0 || running) return;
      setRunning(true);
      setProgress({ done: 0, total: targets.length });
      setBanner(null);
      let cursor = 0;
      const concurrency = Math.min(status.batchConcurrency, targets.length);
      const worker = async () => {
        while (cursor < targets.length) {
          const index = cursor;
          cursor += 1;
          const file = targets[index];
          if (!file) return;
          try {
            const hit = await decideFile(file, mode);
            setResults((current) => ({ ...current, [file.id]: hit }));
            setErrors((current) => {
              const next = { ...current };
              delete next[file.id];
              return next;
            });
            if (hit.fallback) setBanner(hit.fallback.notice);
            setSelectedId((current) => current ?? file.id);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Decide failed.";
            setErrors((current) => ({ ...current, [file.id]: message }));
            setBanner(message);
          } finally {
            setProgress((current) => ({ ...current, done: current.done + 1 }));
          }
        }
      };
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      setRunning(false);
    },
    [mode, running, status],
  );

  if (bootError) {
    return (
      <main className="mx-auto max-w-lg p-8">
        <h1 className="text-xl font-semibold">Raw Signal Router</h1>
        <p className="mt-3 text-sm text-destructive">{bootError}</p>
      </main>
    );
  }

  return (
    <main className="desk-shell">
      <header className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
        <div>
          <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Inbound desk</p>
          <h1 className="text-2xl font-semibold tracking-tight">Raw Signal Router</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="text-foreground">{status?.model ?? "gemini-decision-2"}</span>
            {" · "}
            {status?.command ?? "cd apps/raw-signal-router && bun install && bun run dev"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "recorded" ? "default" : "outline"}
            onClick={() => setMode("recorded")}
          >
            Recorded
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "live" ? "default" : "outline"}
            disabled={!status?.liveAvailable}
            title={status?.liveAvailable ? "Score with Gemini Decision 2" : "Set a server key to enable live"}
            onClick={() => setMode("live")}
          >
            Live
          </Button>
        </div>
      </header>

      <section className="px-4 pb-3">
        <div className="grid gap-2 sm:grid-cols-4">
          <Meter label="Latency" value={totals.lastLatency} hint={totals.latencyLabel} />
          <Meter label="Input tokens" value={String(totals.tokens)} hint="running sum" />
          <Meter label="Input cost" value={formatUsd(totals.cost)} hint={totals.costLabel} />
          <Meter label="Output cost" value={formatUsd(0)} hint="output $0" />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{status?.batchNote}</span>
          {status?.claims.map((claim) => (
            <span key={claim.text}>
              <Badge variant="secondary" className="mr-1">
                {claim.label}
              </Badge>
              {claim.text}
            </span>
          ))}
        </div>
        {progress.total > 0 ? (
          <div className="mt-2">
            <div className="mb-1 flex justify-between text-xs">
              <span>
                Batch {progress.done}/{progress.total}
              </span>
              <span>{running ? "routing" : "idle"}</span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              aria-label="Batch progress"
            >
              <div
                className="h-full bg-foreground"
                style={{ width: `${progress.total === 0 ? 0 : (progress.done / progress.total) * 100}%` }}
              />
            </div>
          </div>
        ) : null}
        {banner ? (
          <p className="mt-2 rounded-md border border-border bg-card px-3 py-2 text-sm" role="status">
            {banner}
          </p>
        ) : null}
      </section>

      <section className="desk-body">
        <aside className="scroll-pane flex flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <DropZone
            onFiles={onDrop}
            disabled={running}
          />
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={loadSamples} disabled={!status || running}>
              <Layers />
              Load sample batch
            </Button>
            <Button type="button" size="sm" onClick={() => void runFiles(files)} disabled={files.length === 0 || running}>
              <Play />
              Run batch
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {files.length} files · {status?.samples.length ?? 0} samples on disk
          </p>
          <ul className="flex flex-col gap-1">
            {files.map((file) => {
              const hit = results[file.id];
              const active = file.id === selectedId;
              return (
                <li key={file.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(file.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${active ? "bg-muted" : "hover:bg-muted/60"}`}
                  >
                    <span>
                      <span className="flex items-center gap-1.5 font-medium">
                        <BlockIcon block={file.blockType} />
                        {file.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">{file.blockType}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {errors[file.id] ? "error" : hit ? LANE_LABEL[hit.answers.queue.choice] : "queued"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <section className="scroll-pane rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          {selected ? (
            <article>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs tracking-wide text-muted-foreground uppercase">{selected.blockType}</p>
                  <h2 className="text-lg font-medium">{selected.title}</h2>
                </div>
                {selectedHit ? <Badge variant="outline">{selectedHit.provenance}</Badge> : null}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{selected.note}</p>
              {selectedHit?.fallback ? <p className="mt-2 text-sm">{selectedHit.fallback.notice}</p> : null}
              <Preview key={selected.id} file={selected} />
              {errors[selected.id] ? <p className="mt-3 text-sm text-destructive">{errors[selected.id]}</p> : null}
              {selectedHit ? (
                <DecisionFacts hit={selectedHit} />
              ) : (
                <Button className="mt-4" type="button" size="sm" disabled={running} onClick={() => void runFiles([selected])}>
                  Route this file
                </Button>
              )}
            </article>
          ) : (
            <div className="flex h-full min-h-48 flex-col justify-center">
              <h2 className="text-lg font-medium">Drop a voicemail, invoice, screenshot, or clip.</h2>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">
                Or load the {status?.samples.length ?? 24}-file sample batch. Each file is one Decisions request. No
                transcription or OCR step — the raw file is the input.
              </p>
            </div>
          )}
        </section>

        <section className="scroll-pane grid grid-cols-2 gap-2">
          {QUEUES.map((queue) => (
            <div key={queue} className="rounded-xl bg-card p-2 ring-1 ring-foreground/10">
              <div className="mb-2 flex items-center justify-between">
                <h2 className={`text-sm font-semibold lane-${queue}`}>{LANE_LABEL[queue]}</h2>
                <span className="meter-num text-xs">{counts[queue]}</span>
              </div>
              <ul className="flex flex-col gap-1">
                {files
                  .filter((file) => results[file.id]?.answers.queue.choice === queue)
                  .map((file) => {
                    const hit = results[file.id];
                    if (!hit) return null;
                    return (
                      <li key={file.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(file.id)}
                          className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-xs hover:bg-muted"
                        >
                          <span className="truncate">{file.title}</span>
                          <span className="meter-num ml-2 shrink-0">{formatScore(hit.answers.urgency.display)}</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </section>
      </section>
    </main>
  );
}

function Meter({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-card px-3 py-2 ring-1 ring-foreground/10">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="meter-num text-xl">{value}</div>
      <div className="text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

function DropZone({ onFiles, disabled }: { onFiles: (files: FileList | File[]) => void; disabled: boolean }) {
  return (
    <label
      className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border px-3 py-5 text-center text-sm"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled) onFiles(event.dataTransfer.files);
      }}
    >
      Drop audio, PDF, image, or video
      <input
        className="sr-only"
        type="file"
        multiple
        disabled={disabled}
        accept="audio/*,video/*,image/*,application/pdf,.pdf,.wav,.mp3,.mp4,.png,.jpg,.jpeg,.webp"
        onChange={(event) => {
          if (event.target.files) onFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </label>
  );
}

function stillUrl(file: DeskFile): string | null {
  if (!file.sample) return null;
  if (file.blockType !== "document" && file.blockType !== "video") return null;
  return `/fixtures/previews/${encodeURIComponent(`${file.name}.png`)}`;
}

function Preview({ file }: { file: DeskFile }) {
  const still = stillUrl(file);
  if (file.blockType === "image") {
    return (
      <img
        data-preview
        className="mt-3 max-h-52 rounded-md border border-border bg-card"
        src={file.previewUrl}
        alt={file.note}
      />
    );
  }
  if (file.blockType === "video") {
    return (
      <video
        data-preview
        className="mt-3 max-h-52 w-full rounded-md border border-border bg-card"
        src={file.previewUrl}
        poster={still ?? undefined}
        controls
        muted
        loop
        playsInline
        preload="metadata"
      />
    );
  }
  if (file.blockType === "audio") {
    return <audio data-preview className="mt-3 w-full" src={file.previewUrl} controls preload="metadata" />;
  }
  if (still) {
    return (
      <img
        data-preview
        className="mt-3 max-h-52 rounded-md border border-border bg-card"
        src={still}
        alt={file.note}
      />
    );
  }
  return (
    <div data-preview className="mt-3 rounded-md border border-border bg-card px-4 py-6 text-sm">
      <p className="font-medium">PDF</p>
      <p className="mt-1 text-muted-foreground">{file.name}</p>
      <a className="mt-2 inline-block underline" href={file.previewUrl}>
        Open file
      </a>
    </div>
  );
}

function DecisionFacts({ hit }: { hit: DecideHit }) {
  const queue = hit.answers.queue;
  const noul = hit.answers.needs_human;
  const urgency = hit.answers.urgency;
  return (
    <>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <h3 className="text-xs text-muted-foreground">Queue</h3>
          <p className={`text-lg font-semibold lane-${queue.choice}`}>{LANE_LABEL[queue.choice]}</p>
          <p className="text-xs text-muted-foreground">confidence {formatScore(queue.confidence)}</p>
        </div>
        <div>
          <h3 className="text-xs text-muted-foreground">Needs a human today</h3>
          <p className="text-lg font-semibold">{noul.yes ? "Yes" : "No"}</p>
          <p className="text-xs text-muted-foreground">
            noul {formatScore(noul.noul)} · confidence {formatScore(noul.confidence)}
          </p>
        </div>
        <div>
          <h3 className="text-xs text-muted-foreground">Urgency 1–5</h3>
          <p className="meter-num text-lg font-semibold">{formatScore(urgency.display)}</p>
          <p className="text-xs text-muted-foreground">score {formatScore(urgency.score)} + 1</p>
          <p className="text-xs text-muted-foreground">{urgency.displayNote}</p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-1">
        {QUEUES.map((name) => {
          const weight = queue.probabilities[name] ?? 0;
          return (
            <li key={name} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2 text-xs">
              <span>{LANE_LABEL[name]}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span className={`block h-full lane-bar-${name}`} style={{ width: `${Math.round(weight * 100)}%` }} />
              </span>
              <span className="meter-num text-right">{formatScore(weight)}</span>
            </li>
          );
        })}
      </ul>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Latency</dt>
          <dd className="meter-num">{formatMs(hit.latencyMs)}</dd>
          <dd className="text-xs text-muted-foreground">{hit.latencyLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Input tokens</dt>
          <dd className="meter-num">{hit.usage.totalInputTokens}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Input cost</dt>
          <dd className="meter-num">{formatUsd(hit.inputCostUsd)}</dd>
          <dd className="text-xs text-muted-foreground">{hit.costLabel}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Output</dt>
          <dd className="meter-num">{formatUsd(hit.outputCostUsd)}</dd>
          <dd className="text-xs text-muted-foreground">
            {hit.outputCostLabel} · {hit.usage.totalOutputTokens} tokens
          </dd>
        </div>
      </dl>
    </>
  );
}

function sampleFile(sample: SampleMeta): DeskFile {
  return {
    id: `sample-${sample.name}`,
    name: sample.name,
    mime: sample.mime,
    title: sample.title,
    note: sample.note,
    sample: sample.name,
    previewUrl: `/fixtures/media/${encodeURIComponent(sample.name)}`,
    blob: null,
    blockType: sample.blockType,
  };
}

async function decideFile(file: DeskFile, mode: RunMode): Promise<DecideHit> {
  if (file.sample) return postDecide({ mode, sample: file.sample });
  if (!file.blob) throw new Error("Dropped file is missing its bytes.");
  return postDecide({
    mode,
    file: { name: file.name, mime: file.mime, dataBase64: await fileToBase64(file.blob) },
  });
}

function summarize(hits: DecideHit[]) {
  if (hits.length === 0) {
    return { lastLatency: "—", latencyLabel: "no decisions yet", tokens: 0, cost: 0, costLabel: "paid-tier estimate" };
  }
  const last = hits[hits.length - 1];
  const tokens = hits.reduce((sum, hit) => sum + hit.usage.totalInputTokens, 0);
  const cost = hits.reduce((sum, hit) => sum + hit.costUsd, 0);
  return {
    lastLatency: last ? formatMs(last.latencyMs) : "—",
    latencyLabel: last?.latencyLabel ?? "recorded fixture latency",
    tokens,
    cost,
    costLabel: last?.costLabel ?? "paid-tier estimate",
  };
}

function countQueues(hits: DecideHit[]): Record<Queue, number> {
  const counts: Record<Queue, number> = { billing: 0, bug: 0, sales: 0, spam: 0 };
  for (const hit of hits) counts[hit.answers.queue.choice] += 1;
  return counts;
}

function BlockIcon({ block }: { block: BlockType }) {
  if (block === "audio") return <AudioLines className="size-3.5" />;
  if (block === "document") return <FileText className="size-3.5" />;
  if (block === "image") return <ImageIcon className="size-3.5" />;
  return <Video className="size-3.5" />;
}
