import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { openPdf, renderPdfPage } from "@/lib/pdf";
import type { MediaKind } from "../../shared/types.ts";

export function MediaStage({
  kind,
  src,
  poster,
  captions,
  title,
  durationSec,
  pageCount,
  transcript,
  page,
  mediaRef,
}: {
  kind: MediaKind;
  src: string;
  poster?: string;
  captions?: string;
  title: string;
  durationSec?: number;
  pageCount?: number;
  transcript?: string;
  page: number;
  mediaRef: { current: HTMLMediaElement | null };
}) {
  return (
    <figure className="flex flex-col gap-2">
      {kind === "pdf" ? (
        <PdfPreview src={src} page={page} pageCount={pageCount} />
      ) : kind === "audio" ? (
        <audio
          ref={(node) => {
            mediaRef.current = node;
          }}
          controls
          preload="metadata"
          src={src}
          className="w-full"
          data-testid="media-audio"
        />
      ) : (
        <video
          ref={(node) => {
            mediaRef.current = node;
          }}
          controls
          width={960}
          height={540}
          poster={poster}
          preload="metadata"
          className="aspect-video w-full rounded-lg bg-black object-contain"
          data-testid="media-video"
        >
          <source src={src} type="video/mp4" />
          {captions ? <track kind="captions" src={captions} srcLang="en" label="English" default /> : null}
        </video>
      )}
      <figcaption className="text-xs text-muted-foreground">
        {title}
        {durationSec ? ` · ${durationSec}s` : ""}
        {pageCount ? ` · ${pageCount} pages` : ""}
        {transcript ? ` · ${transcript}` : ""}
      </figcaption>
    </figure>
  );
}

function PdfPreview({ src, page, pageCount }: { src: string; page: number; pageCount?: number }) {
  const [image, setImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const response = await fetch(src);
        if (!response.ok) throw new Error("Could not load that PDF.");
        const pdf = await openPdf(await response.arrayBuffer());
        const target = Math.min(Math.max(page, 1), pdf.numPages);
        objectUrl = await renderPdfPage(pdf, target);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setImage(objectUrl);
        setError(null);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not render that PDF.");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, page]);

  return (
    <div data-testid="media-pdf" className="overflow-hidden rounded-lg bg-muted">
      {image ? <img src={image} alt={`Page ${page}${pageCount ? ` of ${pageCount}` : ""}`} className="max-h-72 w-full object-contain" /> : null}
      {error ? <p className="p-3 text-sm text-destructive">{error}</p> : null}
      {!image && !error ? <p className="p-3 text-sm text-muted-foreground">Rendering page {page}…</p> : null}
    </div>
  );
}

export function pageLabel(page: number, pageCount?: number): string {
  return pageCount ? `Page ${page} of ${pageCount}` : `Page ${page}`;
}

export function PageJump({ page, pageCount, onPage }: { page: number; pageCount?: number; onPage: (page: number) => void }) {
  const total = pageCount ?? page;
  return (
    <div className="flex items-center gap-2 text-xs">
      <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous page
      </Button>
      <span>{pageLabel(page, pageCount)}</span>
      <Button type="button" variant="outline" size="sm" disabled={page >= total} onClick={() => onPage(page + 1)}>
        Next page
      </Button>
    </div>
  );
}
