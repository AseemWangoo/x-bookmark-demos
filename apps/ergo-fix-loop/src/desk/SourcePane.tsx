import { Textarea } from "@/components/ui/textarea";

export function SourcePane({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <label htmlFor="source" className="text-sm font-medium">
        Buggy function
        <span className="ml-2 font-normal text-muted-foreground">solution.ts</span>
      </label>
      <Textarea
        id="source"
        name="source"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="min-h-36 flex-1 resize-none font-mono text-base! md:text-base!"
        placeholder="Paste a small TypeScript function"
      />
    </div>
  );
}
