import { Badge } from "@/components/ui/badge";
import { formatTokPerSec, formatUsd } from "../../shared/cost.ts";
import type { Metrics as StepMetrics } from "../../shared/types.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Metrics({ metrics }: { metrics: StepMetrics | undefined }) {
  if (!metrics) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="metrics">
        Tokens per second show up after a step. Recorded numbers are a fixture trace, not a measurement from this desk.
      </p>
    );
  }
  const recorded = metrics.label === "recorded";
  return (
    <div className="grid gap-2" data-testid="metrics">
      <div className="flex flex-wrap items-end gap-3">
        <p className="text-3xl font-medium tabular-nums tracking-tight" data-testid="tokens-per-sec">
          {formatTokPerSec(metrics.tokensPerSec)}
          <span className="ml-2 text-sm font-normal text-muted-foreground">tok/s</span>
        </p>
        <Tooltip>
          <TooltipTrigger type="button" className="rounded-4xl" data-testid="metric-label">
            <Badge variant={recorded ? "secondary" : "default"}>{recorded ? "recorded" : "live"}</Badge>
          </TooltipTrigger>
          <TooltipContent>
            {recorded
              ? "Fixture trace. Not measured on OpenRouter or Bedrock."
              : "Output tokens, including reasoning tokens, divided by this run's generation wall time."}
          </TooltipContent>
        </Tooltip>
        <p className="text-lg tabular-nums" data-testid="step-cost">
          {formatUsd(metrics.costUsd)}
        </p>
      </div>
      <p className="text-sm" data-testid="metric-caption">
        {recorded
          ? "Recorded fixture trace. Not measured on OpenRouter or Bedrock."
          : "Live measurement: output tokens (reasoning included) divided by generation wall time."}
      </p>
      <p className="text-sm text-muted-foreground" data-testid="rate-label">
        {metrics.rateLabel}
      </p>
      <p className="text-xs text-muted-foreground">
        {metrics.inputTokens} input · {metrics.outputTokens} output, of which {metrics.reasoningTokens} are reasoning
        tokens billed as output · {(metrics.generationMs / 1000).toFixed(1)}s wall
      </p>
    </div>
  );
}
