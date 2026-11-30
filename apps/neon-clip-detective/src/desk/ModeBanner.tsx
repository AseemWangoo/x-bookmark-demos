import { Badge } from "@/components/ui/badge";
import type { ModePayload } from "../../shared/types.ts";

export function ModeBanner({ mode, selected }: { mode: ModePayload | null; selected: "recorded" | "live" }) {
  const recorded = selected === "recorded";
  return (
    <section className="mx-4 mb-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10" data-testid="mode-banner" aria-label="Mode">
      <div className="flex flex-wrap items-center gap-2">
        <Badge data-testid="mode-badge">{recorded ? "Recorded demo mode" : "Live mode"}</Badge>
        <Badge variant="outline">gemini-4-neon</Badge>
        <Badge variant="outline">@google/genai@3.6.1</Badge>
        <Badge variant="outline">not Antigravity / not OAuth</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Neon is not on the Gemini API Free tier. {recorded ? "Recorded demo mode replays fixture traces. No Google call." : "Live mode uses a paid GEMINI_API_KEY."}
      </p>
      <p className="mt-1 font-mono text-xs text-muted-foreground">
        {mode?.run ?? "cd apps/neon-clip-detective && bun install && bun run dev"}
        {mode ? ` · thinking ${mode.thinkingLevel}` : ""}
      </p>
    </section>
  );
}
