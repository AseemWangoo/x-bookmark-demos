import { Badge } from "@/components/ui/badge";
import type { ModePayload, RunView } from "../../shared/types.ts";

export function ModeBanner({ mode, run }: { mode: ModePayload | null; run: RunView | null }) {
  const banner = run?.banner ?? mode?.banner ?? "recorded demo mode";
  return (
    <section className="mx-4 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10" data-testid="banner" aria-label="Mode">
      <div className="flex flex-wrap items-center gap-2">
        <Badge data-testid="mode-badge">{banner}</Badge>
        <span className="text-sm text-muted-foreground">{mode?.model ?? "amazon/ergo-1.0"}</span>
        <span className="text-sm text-muted-foreground">{mode?.sdk ?? "openai@7.65.0"}</span>
      </div>
      <p className="mt-2 text-sm">{mode?.license ?? "open-weight under the Amazon Ergo Open-Weights License"}</p>
      <p className="mt-1 font-mono text-xs text-muted-foreground">{mode?.run}</p>
      <p className="mt-2 text-sm text-muted-foreground">{mode?.sandbox}</p>
      {run?.fallback ? <p className="mt-2 text-sm">{run.fallback}</p> : null}
    </section>
  );
}
