import { quoteCart as quoteBuggy } from "../../cart/buggy.ts";
import { quoteCart as quoteFixed } from "../../cart/fixed.ts";
import { EXAMPLES } from "../../shared/examples.ts";
import { formatCents } from "../../shared/format.ts";
import { owedQuote } from "../../shared/model.ts";
import type { Implementation } from "../../shared/types.ts";
import type { Quote } from "../../cart/types.ts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Examples({ implementation }: { implementation: Implementation }) {
  const quote = implementation === "buggy" ? quoteBuggy : quoteFixed;
  return (
    <Card className="min-w-0 max-w-full">
      <CardHeader>
        <CardTitle>Worked carts</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {EXAMPLES.map((example) => {
          const owed = owedQuote(example.cart);
          const got = quote(example.cart);
          const same = JSON.stringify(owed) === JSON.stringify(got);
          return (
            <div key={example.id} className="grid gap-1 border-t border-border pt-3 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{example.title}</span>
                <Badge variant={same ? "secondary" : "destructive"}>{same ? "Match" : "Mismatch"}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{example.detail}</p>
              <p className="font-mono text-xs break-words">Owed {money(owed)}</p>
              <p className="font-mono text-xs break-words">This cart {money(got)}</p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function money(quote: Quote): string {
  return `${formatCents(quote.totalCents)} total, ${formatCents(quote.discountCents)} off, ${formatCents(quote.handlingCents)} handling`;
}
