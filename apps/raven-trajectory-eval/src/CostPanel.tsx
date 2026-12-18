import { CLAIMS } from "./lib/claims.ts";
import { CLAIM_TAG } from "./lib/labels.ts";

export function CostPanel() {
  return (
    <section className="cost-strip" data-cost-panel aria-label="LangChain claims">
      {CLAIMS.map((claim) => (
        <article key={claim.id}>
          <p className="text-sm font-medium leading-snug">{claim.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">{claim.detail}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="claim-tag">{CLAIM_TAG}</span>
            <a className="text-xs underline underline-offset-2" href={claim.source}>
              {claim.sourceTitle}
            </a>
          </p>
        </article>
      ))}
    </section>
  );
}
