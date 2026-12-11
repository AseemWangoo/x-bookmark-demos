import { useEffect, useState } from "react";
import { Film, ImageIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { DraftRequest } from "../shared/schema.ts";
import {
  OLLAMA_MODEL,
  OPENROUTER_MODEL,
  PUBLISHER_CLAIMS,
  RUN_COMMAND,
  type EvidenceSource,
  type FixtureCard,
  type IssueDraft,
  type Meter,
  type ProviderId,
  type RunMode,
  type ServerEvent,
  type StatusPayload,
} from "../shared/types.ts";
import { emptyDraft } from "../shared/issue.ts";
import { IssueForm } from "./desk/IssueForm.tsx";
import { MeterPanel } from "./desk/MeterPanel.tsx";
import { fetchStatus, streamDraft } from "./lib/api.ts";
import { readImageFile, sampleClip, type DeskImage } from "./lib/sample.ts";

export default function App() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [mode, setMode] = useState<RunMode>("recorded");
  const [provider, setProvider] = useState<ProviderId>("ollama");
  const [fixtureId, setFixtureId] = useState<string | null>(null);
  const [source, setSource] = useState<EvidenceSource>("image");
  const [images, setImages] = useState<DeskImage[]>([]);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<IssueDraft>(emptyDraft);
  const [streamText, setStreamText] = useState("");
  const [parsed, setParsed] = useState<boolean | null>(null);
  const [meter, setMeter] = useState<Meter | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [statusText, setStatusText] = useState("Recorded mode is the default. Load a fixture or drop a file.");

  useEffect(() => {
    fetchStatus()
      .then(setStatus)
      .catch((error: unknown) => {
        setStatusText(error instanceof Error ? error.message : "Status check failed.");
      });
  }, []);

  useEffect(() => {
    return () => {
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [clipUrl]);

  async function loadFixture(card: FixtureCard) {
    setNotice(null);
    setMeter(null);
    setDraft(emptyDraft);
    setStreamText("");
    setParsed(null);
    setFixtureId(card.id);
    setSource(card.kind);
    try {
      const response = await fetch(`/fixtures/${card.media}`);
      if (!response.ok) throw new Error(`Missing fixture ${card.media}`);
      const blob = await response.blob();
      if (card.kind === "clip") {
        const file = new File([blob], "toast-clip.mp4", { type: "video/mp4" });
        const frames = await sampleClip(file);
        setImages(frames);
        setClipUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(blob);
        });
        setStatusText(`Sampled ${frames.length} frames from the fixture clip. Recorded mode will replay the saved draft.`);
      } else {
        const file = new File([blob], "checkout-overlap.png", { type: "image/png" });
        setImages([await readImageFile(file)]);
        setClipUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return null;
        });
        setStatusText("Fixture screenshot loaded. Recorded mode will replay the saved draft.");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Could not load the fixture.";
      toast.error(message);
      setStatusText(message);
    }
  }

  async function onFiles(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setFixtureId(null);
    setNotice(null);
    setMeter(null);
    setDraft(emptyDraft);
    setStreamText("");
    setParsed(null);
    try {
      if (file.type.startsWith("video/")) {
        const frames = await sampleClip(file);
        setSource("clip");
        setImages(frames);
        setClipUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(file);
        });
        setStatusText(`Sampled ${frames.length} frames. Clips are sent as frames. Switch to Live to read them, or load a fixture for recorded mode.`);
      } else {
        setSource("image");
        setImages([await readImageFile(file)]);
        setClipUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return null;
        });
        setStatusText("Screenshot loaded. Recorded mode only replays a fixture. Switch to Live to send this image.");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Could not read that file.";
      toast.error(message);
      setStatusText(message);
    }
  }

  async function onDraft() {
    setPending(true);
    setNotice(null);
    setMeter(null);
    setStreamText("");
    setParsed(null);
    setDraft(emptyDraft);
    setStatusText(mode === "recorded" ? "Playing the recorded fixture." : "Requesting a live draft.");
    const body: DraftRequest = {
      mode,
      provider,
      fixtureId,
      source,
      images: images.map((image) => ({ mediaType: image.mediaType, dataBase64: image.dataBase64 })),
    };
    const controller = new AbortController();
    try {
      await streamDraft(body, (event) => applyEvent(event, setDraft, setStreamText, setParsed, setMeter, setNotice, setStatusText), controller.signal);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Draft failed.";
      setStatusText(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <a className="skip-link" href="#issue-title">
        Skip to issue draft
      </a>
      <header className="border-b px-4 py-3">
        <p className="text-[11px] tracking-wide text-muted-foreground uppercase">Qwen4-35B-A3B</p>
        <h1 className="text-xl font-semibold tracking-tight">Screenshot to issue</h1>
        <p className="mt-1 font-mono text-xs" data-testid="banner-command">
          {RUN_COMMAND}
        </p>
        <p className="mt-1 max-w-4xl text-xs text-muted-foreground" data-testid="banner-claims">
          {PUBLISHER_CLAIMS} Default mode is recorded, even when a key is set. Live is opt-in: Ollama {OLLAMA_MODEL} or OpenRouter {OPENROUTER_MODEL}. Reasoning is requested at low. Fixture screenshots and clips are labeled fixtures. Clips go in as sampled frames.
        </p>
      </header>
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="evidence-heading" className="flex flex-col gap-3">
          <h2 id="evidence-heading" className="text-sm font-medium">
            Evidence
          </h2>
          <label htmlFor="evidence" className="rounded-xl border border-dashed px-3 py-4 text-sm">
            Drop a screenshot or a short clip
            <span className="mt-1 block text-xs text-muted-foreground">
              PNG, JPEG, WEBP, MP4, or WEBM. A clip is sampled into frames before it is sent.
            </span>
          </label>
          <input
            id="evidence"
            data-testid="evidence-input"
            className="block w-full text-sm"
            type="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
            onChange={(event) => void onFiles(event.target.files)}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Fixture screenshots">
            {(status?.fixtures ?? []).map((card) => (
              <Button
                key={card.id}
                type="button"
                size="lg"
                variant={fixtureId === card.id ? "default" : "outline"}
                className="min-h-12"
                data-testid={`fixture-${card.id}`}
                onClick={() => void loadFixture(card)}
              >
                {card.kind === "clip" ? <Film aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                {card.label}
              </Button>
            ))}
          </div>
          {clipUrl ? (
            <video className="max-h-48 w-full rounded-lg bg-muted" controls src={clipUrl} data-testid="clip-preview" />
          ) : null}
          {images.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2">
              {images.map((image) => (
                <li key={image.label}>
                  <img src={image.dataUrl} alt={image.label} className="w-full rounded-lg ring-1 ring-foreground/10" />
                  <p className="mt-1 text-[11px] text-muted-foreground">{image.label}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No evidence loaded.</p>
          )}
          <fieldset className="grid gap-2">
            <legend className="text-xs font-medium">Run mode</legend>
            <div className="flex flex-wrap gap-3">
              <Choice name="mode" value="recorded" current={mode} label="Recorded" testId="mode-recorded" onSelect={setMode} />
              <Choice name="mode" value="live" current={mode} label="Live" testId="mode-live" onSelect={setMode} />
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-xs font-medium">Live provider</legend>
            <div className="flex flex-wrap gap-3">
              <Choice
                name="provider"
                value="ollama"
                current={provider}
                label={`Ollama ${OLLAMA_MODEL}`}
                testId="provider-ollama"
                onSelect={setProvider}
              />
              <Choice
                name="provider"
                value="openrouter"
                current={provider}
                label={`OpenRouter ${OPENROUTER_MODEL}`}
                testId="provider-openrouter"
                onSelect={setProvider}
              />
            </div>
            <p className="text-xs text-muted-foreground" data-testid="provider-status">
              Ollama {status?.ollama.reachable ? `reachable at ${status.ollama.host}` : "not reachable"}. OpenRouter{" "}
              {status?.openrouter.configured ? "key is set" : "key is not set"}. Live stays off until you select it.
            </p>
          </fieldset>
          <Button type="button" className="min-h-12" data-testid="draft-issue" disabled={pending} onClick={() => void onDraft()}>
            {pending ? "Drafting…" : "Draft issue"}
          </Button>
          <p role="status" className="text-xs text-muted-foreground" data-testid="run-status">
            {notice ?? statusText}
          </p>
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          <MeterPanel meter={meter} />
          <IssueForm draft={draft} streamText={streamText} parsed={parsed} onChange={setDraft} />
        </div>
      </main>
    </>
  );
}

function Choice<T extends string>({
  name,
  value,
  current,
  label,
  testId,
  onSelect,
}: {
  name: string;
  value: T;
  current: T;
  label: string;
  testId: string;
  onSelect: (value: T) => void;
}) {
  return (
    <label className="flex min-h-12 items-center gap-2 rounded-lg border px-3 text-sm has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
      <input
        type="radio"
        name={name}
        value={value}
        data-testid={testId}
        checked={current === value}
        onChange={() => onSelect(value)}
      />
      {label}
    </label>
  );
}

function applyEvent(
  event: ServerEvent,
  setDraft: (draft: IssueDraft) => void,
  setStreamText: (value: string | ((current: string) => string)) => void,
  setParsed: (value: boolean | null) => void,
  setMeter: (meter: Meter) => void,
  setNotice: (value: string | null) => void,
  setStatusText: (value: string) => void,
): void {
  switch (event.type) {
    case "meta":
      setStatusText(event.mode === "recorded" ? "Playing recorded fixture." : `Live ${event.provider} · ${event.model}`);
      return;
    case "delta":
      setStreamText((current) => current + event.text);
      return;
    case "draft":
      setDraft(event.draft);
      setParsed(event.parsed);
      setStatusText("Draft ready. Edit it here. Nothing was posted.");
      return;
    case "meter":
      setMeter(event.meter);
      return;
    case "notice":
      setNotice(event.message);
      setStatusText(event.message);
      return;
    case "error":
      setStatusText(event.message);
      toast.error(event.message);
      return;
    case "done":
      return;
    default: {
      const unreachable: never = event;
      return unreachable;
    }
  }
}
