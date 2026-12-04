import type { ModePayload } from "../../shared/types.ts";
import { Badge } from "@/components/ui/badge";

export function Banner({ mode }: { mode: ModePayload | null }) {
  const sample =
    mode?.sample === null || mode === null
      ? "Full gap check"
      : `GAP_SAMPLE=${mode.sample}`;
  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>Early preview</Badge>
        <Badge variant="secondary">@tanstack/oracles@{mode?.version ?? "0.0.1"}</Badge>
        <Badge variant="outline">Vendored · npm release &lt; 72h</Badge>
        <Badge variant="outline">{mode?.license ?? "MIT"}</Badge>
        <Badge variant="outline">No API key</Badge>
        <Badge variant="outline">{sample}</Badge>
      </div>
      <div className="grid gap-1">
        <h1 className="text-2xl font-medium tracking-tight">Oracle Bug Hunt</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Early preview of <code>@tanstack/oracles@0.0.1</code>, vendored because the npm release is younger than 72
          hours. MIT, Copyright (c) 2026-present Tanner Linsley. No API key. Hand-authored fixture cart and oracles —
          not a live coding-agent session.
        </p>
        <p className="font-mono text-xs text-muted-foreground">cd apps/oracle-bug-hunt && bun install && bun run dev</p>
      </div>
    </header>
  );
}
