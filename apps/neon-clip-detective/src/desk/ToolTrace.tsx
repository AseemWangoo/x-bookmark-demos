import { ScrollArea } from "@/components/ui/scroll-area";
import type { TraceEvent } from "../../shared/types.ts";

export function ToolTrace({ trace }: { trace: TraceEvent[] }) {
  return (
    <div data-testid="tool-trace">
      {trace.length === 0 ? <p className="text-sm text-muted-foreground">No chunks inspected yet.</p> : null}
      <ol className="flex flex-col gap-2">
        {trace.map((event, index) => {
          const media = event.functionResult.result.find((block) => block.type !== "text");
          return (
            <li key={`${event.functionResult.call_id}-${index}`} className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
              <p className="font-medium">
                {index + 1}. {event.name}
                {event.functionResult.is_error ? " failed" : ""}
              </p>
              <p className="font-mono text-xs text-muted-foreground">{JSON.stringify(event.args)}</p>
              <p>{event.label}</p>
              <p className="font-mono text-xs text-muted-foreground">{summarize(media)}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ToolTraceScroll({ trace }: { trace: TraceEvent[] }) {
  return (
    <ScrollArea className="h-64">
      <ToolTrace trace={trace} />
    </ScrollArea>
  );
}

function summarize(block: TraceEvent["functionResult"]["result"][number] | undefined): string {
  if (!block || block.type === "text") return "";
  if (block.type === "video") {
    const layers = block.processing.content_layers?.join(",") ?? "frames";
    const bytes = block.data ? `${Math.round((block.data.length * 3) / 4)} byte inline video` : block.uri;
    return `video ${block.processing.start_offset}–${block.processing.end_offset} ${layers} · ${bytes}`;
  }
  if (block.type === "audio") {
    const range = block.processing?.start_offset ? `${block.processing.start_offset}–${block.processing.end_offset ?? ""}` : "full";
    const bytes = block.data ? `${Math.round((block.data.length * 3) / 4)} byte inline audio` : block.uri;
    return `audio ${range} · ${bytes}`;
  }
  const pages = block.processing.page_options;
  const bytes = block.data ? `${Math.round((block.data.length * 3) / 4)} byte inline pdf` : block.uri;
  return `pdf pages ${pages.start_page}–${pages.end_page} · ${bytes}`;
}
