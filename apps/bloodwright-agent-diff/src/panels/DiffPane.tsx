import { classifyDiffLine, looksLikeDiff } from "../../shared/diff.ts";
import { ScrollArea } from "@/components/ui/scroll-area";

export function DiffPane({
  title,
  text,
  empty,
}: {
  title: string;
  text: string;
  empty: string;
}) {
  const lines = text ? text.split("\n") : [];
  const colorDiff = looksLikeDiff(text);
  return (
    <div className="diff-pane" data-diff-pane={title}>
      <h3>{title}</h3>
      <ScrollArea className="diff-scroll">
        {lines.length === 0 ? (
          <p className="muted">{empty}</p>
        ) : (
          <pre>
            {lines.map((line, index) => {
              const kind = colorDiff ? classifyDiffLine(line) : "plain";
              return (
                <div key={`${index}-${line}`} className={`diff-line diff-${kind}`}>
                  {line || " "}
                </div>
              );
            })}
          </pre>
        )}
      </ScrollArea>
    </div>
  );
}
