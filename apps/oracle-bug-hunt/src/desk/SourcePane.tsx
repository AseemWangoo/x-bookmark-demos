import buggySource from "../../cart/buggy.ts?raw";
import fixedSource from "../../cart/fixed.ts?raw";
import type { Implementation } from "../../shared/types.ts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SourcePane({ implementation }: { implementation: Implementation }) {
  const source = implementation === "buggy" ? buggySource : fixedSource;
  const file = implementation === "buggy" ? "cart/buggy.ts" : "cart/fixed.ts";
  return (
    <Card className="min-w-0 max-w-full">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Cart fixture
          <Badge variant={implementation === "buggy" ? "destructive" : "secondary"}>
            {implementation === "buggy" ? "Buggy" : "Fixed"}
          </Badge>
          <span className="font-mono text-xs font-normal text-muted-foreground">{file}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="min-w-0">
        <pre className="max-h-80 w-full max-w-full overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background/60 p-3 font-mono text-xs leading-5">
          <code>{source}</code>
        </pre>
      </CardContent>
    </Card>
  );
}
