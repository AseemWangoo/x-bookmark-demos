import { segmentAnswer } from "../../shared/citations.ts";
import type { AskView, Citation, MediaKind } from "../../shared/types.ts";

export function AnswerPane({
  view,
  pending,
  mediaKind,
  onSeek,
  onPage,
}: {
  view: AskView | null;
  pending: boolean;
  mediaKind: MediaKind;
  onSeek: (seconds: number) => void;
  onPage: (page: number) => void;
}) {
  const segments = view ? segmentAnswer(view.answer, view.citations) : [];
  return (
    <section aria-live="polite" data-testid="answer" className="text-sm leading-6">
      {pending ? <p className="text-muted-foreground">Inspecting…</p> : null}
      {!pending && !view ? <p className="text-muted-foreground">Ask a question to replay the recorded trace.</p> : null}
      {view?.fallback ? <p className="mb-2 text-muted-foreground">{view.fallback}</p> : null}
      {view ? (
        <p>
          {segments.map((segment, index) => {
            if (segment.type === "text") return <span key={index}>{segment.text}</span>;
            return (
              <CitationButton
                key={`${segment.citation.start}-${segment.citation.label}`}
                citation={segment.citation}
                mediaKind={mediaKind}
                onSeek={onSeek}
                onPage={onPage}
              />
            );
          })}
        </p>
      ) : null}
      {view ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {view.banner}. Citations are parsed from this answer. Recorded text is a fixture, not a Neon sample.
        </p>
      ) : null}
    </section>
  );
}

function CitationButton({
  citation,
  mediaKind,
  onSeek,
  onPage,
}: {
  citation: Citation;
  mediaKind: MediaKind;
  onSeek: (seconds: number) => void;
  onPage: (page: number) => void;
}) {
  const time = citation.kind === "time";
  const label = time ? `Seek to ${citation.label}` : `Show ${citation.label}`;
  return (
    <button
      type="button"
      className="mx-0.5 inline rounded-md bg-primary/15 px-1 font-mono text-primary underline-offset-2 hover:underline"
      data-testid={time ? "citation-time" : "citation-page"}
      aria-label={label}
      onClick={() => {
        if (citation.kind === "time" && (mediaKind === "video" || mediaKind === "audio")) onSeek(citation.seconds);
        if (citation.kind === "page" && mediaKind === "pdf") onPage(citation.page);
      }}
    >
      {citation.label}
    </button>
  );
}
