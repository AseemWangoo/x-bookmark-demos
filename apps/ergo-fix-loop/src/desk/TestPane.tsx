import { Textarea } from "@/components/ui/textarea";

export function TestPane({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <label htmlFor="tests" className="text-sm font-medium">
        Failing tests
        <span className="ml-2 font-normal text-muted-foreground">solution.test.ts · bun:test</span>
      </label>
      <Textarea
        id="tests"
        name="tests"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="min-h-36 flex-1 resize-none font-mono text-base! md:text-base!"
        placeholder="Paste the bun:test file that fails"
      />
    </div>
  );
}
