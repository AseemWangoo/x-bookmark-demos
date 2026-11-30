import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { askClip, fetchFixtures, fetchMode, fileToBase64, type FixtureSummary } from "@/lib/api";
import { AnswerPane } from "@/desk/AnswerPane";
import { MediaStage, PageJump } from "@/desk/MediaStage";
import { ModeBanner } from "@/desk/ModeBanner";
import { ToolTraceScroll } from "@/desk/ToolTrace";
import { FIXTURES } from "../shared/catalog.ts";
import type { AskView, MediaKind, ModePayload, OfficialMime } from "../shared/types.ts";

type Upload = {
  file: File;
  url: string;
  mimeType: OfficialMime;
  kind: MediaKind;
  durationSec?: number;
  pageCount?: number;
};

const UPLOAD_LIMIT = 4 * 1024 * 1024;

export default function App() {
  const [mode, setMode] = useState<ModePayload | null>(null);
  const [fixtures, setFixtures] = useState<FixtureSummary[]>([...FIXTURES]);
  const [fixtureId, setFixtureId] = useState(FIXTURES[0]?.id ?? "pricing-talk");
  const [upload, setUpload] = useState<Upload | null>(null);
  const [question, setQuestion] = useState(FIXTURES[0]?.question ?? "");
  const [selectedMode, setSelectedMode] = useState<"recorded" | "live">("recorded");
  const [pending, setPending] = useState(false);
  const [view, setView] = useState<AskView | null>(null);
  const [page, setPage] = useState(1);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const fixture = fixtures.find((item) => item.id === fixtureId) ?? fixtures[0];

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([fetchMode(controller.signal), fetchFixtures(controller.signal)])
      .then(([nextMode, nextFixtures]) => {
        if (controller.signal.aborted) return;
        setMode(nextMode);
        if (nextFixtures.length > 0) setFixtures(nextFixtures);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("The clip API is not reachable.");
      });
    return () => controller.abort();
  }, []);

  function pickFixture(id: string): void {
    const next = fixtures.find((item) => item.id === id);
    if (!next) return;
    setFixtureId(id);
    setUpload(null);
    setQuestion(next.question);
    setView(null);
    setPage(1);
    mediaRef.current = null;
  }

  function chooseMode(next: "recorded" | "live"): void {
    if (next === "live" && mode && !mode.liveAvailable) {
      toast.error("Live mode needs a paid GEMINI_API_KEY. Neon is not on the Gemini API Free tier.");
      setSelectedMode("recorded");
      return;
    }
    setSelectedMode(next);
  }

  async function onAsk(): Promise<void> {
    if (!question.trim() || pending) return;
    setPending(true);
    try {
      const body = upload
        ? {
            question,
            mode: selectedMode,
            upload: {
              name: upload.file.name,
              mimeType: upload.mimeType,
              dataBase64: await fileToBase64(upload.file),
              durationSec: upload.durationSec,
              pageCount: upload.pageCount,
            },
          }
        : { question, mode: selectedMode, fixtureId };
      const next = await askClip(body);
      setView(next);
      if (next.fallback) toast.message(next.fallback);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ask failed.");
    } finally {
      setPending(false);
    }
  }

  async function onFile(file: File): Promise<void> {
    const classified = classifyFile(file);
    if (!classified) {
      toast.error("Use an mp4, wav, mp3, or PDF.");
      return;
    }
    if (file.size > UPLOAD_LIMIT) {
      toast.error("Keep uploads under 4 MB. The fixtures are the recorded path.");
      return;
    }
    if (upload?.url) URL.revokeObjectURL(upload.url);
    const url = URL.createObjectURL(file);
    const durationSec = classified.kind === "pdf" ? undefined : await readDuration(classified.kind, url);
    setUpload({ file, url, mimeType: classified.mimeType, kind: classified.kind, durationSec });
    setView(null);
    setPage(1);
    mediaRef.current = null;
  }

  function onSeek(seconds: number): void {
    const element = mediaRef.current;
    if (!element) return;
    element.currentTime = seconds;
    void element.play().catch(() => undefined);
  }

  const activeKind = upload?.kind ?? fixture?.kind ?? "video";
  const activeSrc = upload?.url ?? fixture?.src ?? "";
  const activeTitle = upload?.file.name ?? fixture?.title ?? "Clip";

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-baseline justify-between gap-3 px-4 py-3">
        <div>
          <h1 className="text-base font-medium tracking-tight">Neon Clip Detective</h1>
          <p className="text-xs text-muted-foreground">Gemini 4 Neon inspects a clip through tool results</p>
        </div>
      </header>
      <ModeBanner mode={mode} selected={selectedMode} />
      <main className="grid min-h-0 flex-1 gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Media</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Tabs value={fixtureId} onValueChange={(value) => { if (typeof value === "string" && value) pickFixture(value); }}>
              <TabsList>
                {fixtures.map((item) => (
                  <TabsTrigger key={item.id} value={item.id} data-testid={`fixture-${item.id}`}>
                    {item.title}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <label htmlFor="media-file" className="text-sm">
              Drop a short mp4, wav, or PDF, or choose a file
              <input
                id="media-file"
                className="mt-1 block w-full text-sm"
                type="file"
                accept="video/mp4,audio/wav,audio/mpeg,application/pdf,.mp4,.wav,.mp3,.pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void onFile(file);
                }}
              />
            </label>
            <div
              className="rounded-lg border border-dashed border-border p-2"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void onFile(file);
              }}
            >
              {fixture || upload ? (
                <MediaStage
                  kind={activeKind}
                  src={activeSrc}
                  poster={upload ? undefined : fixture?.poster}
                  captions={upload ? undefined : fixture?.captions}
                  title={activeTitle}
                  durationSec={upload?.durationSec ?? fixture?.durationSec}
                  pageCount={upload?.pageCount ?? fixture?.pageCount}
                  transcript={upload ? undefined : fixture?.transcript}
                  page={page}
                  mediaRef={mediaRef}
                />
              ) : null}
            </div>
            {activeKind === "pdf" ? <PageJump page={page} pageCount={upload?.pageCount ?? fixture?.pageCount} onPage={setPage} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={selectedMode === "recorded" ? "default" : "outline"} aria-pressed={selectedMode === "recorded"} onClick={() => chooseMode("recorded")}>
                Recorded demo mode
              </Button>
              <Button type="button" variant={selectedMode === "live" ? "default" : "outline"} aria-pressed={selectedMode === "live"} onClick={() => chooseMode("live")}>
                Live
              </Button>
              {upload ? <Badge variant="outline">Upload · not a fixture</Badge> : <Badge variant="outline">Fixture media</Badge>}
            </div>
            <label htmlFor="question" className="text-sm">
              Question
              <Input id="question" className="mt-1" value={question} data-testid="question" onChange={(event) => setQuestion(event.target.value)} />
            </label>
            <Button type="button" data-testid="ask" disabled={pending || question.trim().length === 0} onClick={() => void onAsk()}>
              {pending ? "Asking…" : "Ask"}
            </Button>
          </CardContent>
        </Card>
        <div className="flex min-h-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Answer</CardTitle>
            </CardHeader>
            <CardContent>
              <AnswerPane view={view} pending={pending} mediaKind={activeKind} onSeek={onSeek} onPage={setPage} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Tool-call trace</CardTitle>
            </CardHeader>
            <CardContent>
              <ToolTraceScroll trace={view?.trace ?? []} />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

function classifyFile(file: File): { kind: MediaKind; mimeType: OfficialMime } | undefined {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type === "video/mp4" || name.endsWith(".mp4")) return { kind: "video", mimeType: "video/mp4" };
  if (type === "audio/wav" || type === "audio/wave" || type === "audio/x-wav" || name.endsWith(".wav")) {
    return { kind: "audio", mimeType: "audio/wav" };
  }
  if (type === "audio/mpeg" || type === "audio/mp3" || name.endsWith(".mp3")) return { kind: "audio", mimeType: "audio/mpeg" };
  if (type === "application/pdf" || name.endsWith(".pdf")) return { kind: "pdf", mimeType: "application/pdf" };
  return undefined;
}

function readDuration(kind: MediaKind, url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const element = document.createElement(kind === "audio" ? "audio" : "video");
    const finish = (value: number | undefined) => {
      element.src = "";
      resolve(value);
    };
    element.preload = "metadata";
    element.onloadedmetadata = () => finish(Number.isFinite(element.duration) ? element.duration : undefined);
    element.onerror = () => finish(undefined);
    element.src = url;
  });
}
