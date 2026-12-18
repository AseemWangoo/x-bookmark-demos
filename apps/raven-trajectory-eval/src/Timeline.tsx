import { useEffect } from "react";

import { Badge } from "./components/ui/badge.tsx";
import { highlightRange } from "./lib/evidence.ts";
import type { TimelineItem } from "./lib/trajectory.ts";

export type Highlight = {
  id: string;
  text: string;
  start?: number;
  end?: number;
  nonce: number;
};

export function Timeline({
  items,
  highlight,
  empty,
}: {
  items: TimelineItem[];
  highlight: Highlight | null;
  empty: string;
}) {
  useEffect(() => {
    if (!highlight) return;
    document.getElementById(highlight.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight]);

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }

  return (
    <ol className="flex flex-col gap-2">
      {items.map((item) => {
        const active = highlight?.id === item.id;
        const shown = heading(item);
        const bodyRange = active ? highlightRange(item.body, highlight.text, highlight.start, highlight.end) : null;
        const titleRange = active && !bodyRange ? highlightRange(shown, highlight.text) : null;
        return (
          <li key={item.id}>
            <article
              id={item.id}
              data-timeline-id={item.id}
              data-kind={item.kind}
              data-highlighted={active ? "true" : "false"}
              className={active ? "timeline-item timeline-hit" : "timeline-item"}
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="mono text-muted-foreground">{item.number}</span>
                <Badge variant="outline">{badgeLabel(item)}</Badge>
                {shown ? <span className="text-sm font-medium">{mark(shown, titleRange)}</span> : null}
              </div>
              {item.body ? <p className="mono text-foreground/90">{mark(item.body, bodyRange)}</p> : null}
            </article>
          </li>
        );
      })}
    </ol>
  );
}

function badgeLabel(item: TimelineItem): string {
  switch (item.kind) {
    case "turn":
      return item.role;
    case "tool_call":
      return "tool call";
    case "tool_result":
      return "tool result";
    default: {
      const exhaustive: never = item.kind;
      return exhaustive;
    }
  }
}

function heading(item: TimelineItem): string {
  if (item.kind === "tool_call") return item.title.replace(/^tool call\s+/, "");
  return "";
}

function mark(text: string, range: { start: number; end: number } | null) {
  if (!range) return text;
  return (
    <>
      {text.slice(0, range.start)}
      <mark className="evidence-mark">{text.slice(range.start, range.end)}</mark>
      {text.slice(range.end)}
    </>
  );
}
