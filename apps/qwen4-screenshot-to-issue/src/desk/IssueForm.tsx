import type { ReactNode } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatIssue } from "../../shared/issue.ts";
import type { IssueDraft } from "../../shared/types.ts";

export function IssueForm({
  draft,
  streamText,
  parsed,
  onChange,
}: {
  draft: IssueDraft;
  streamText: string;
  parsed: boolean | null;
  onChange: (draft: IssueDraft) => void;
}) {
  async function copyDraft() {
    const text = formatIssue(draft);
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Draft copied. It was not posted.");
    } catch {
      toast.error("Could not copy. Select the draft and copy it yourself.");
    }
  }

  return (
    <section aria-labelledby="draft-heading" className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="draft-heading" className="text-sm font-medium">
          Issue draft
        </h2>
        <Button type="button" variant="outline" className="min-h-12" data-testid="copy-draft" onClick={() => void copyDraft()}>
          <Copy aria-hidden="true" />
          Copy draft
        </Button>
      </div>
      <p data-testid="not-posted" className="text-xs text-muted-foreground">
        This draft is editable and stays in the browser. It is never posted to GitHub.
      </p>
      {parsed === false ? (
        <p className="text-xs" role="status">
          The model text was not JSON. It is in Actual so you can edit it.
        </p>
      ) : null}
      {streamText && parsed === null ? (
        <pre data-testid="stream" className="max-h-28 overflow-auto rounded-lg bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
          {streamText}
        </pre>
      ) : null}
      <div className="grid gap-3">
        <Field id="issue-title" label="Title">
          <Input
            id="issue-title"
            data-testid="issue-title"
            className="h-12 min-h-12 text-base"
            value={draft.title}
            autoComplete="off"
            onChange={(event) => onChange({ ...draft, title: event.target.value })}
          />
        </Field>
        <Field id="issue-labels" label="Labels">
          <Input
            id="issue-labels"
            data-testid="issue-labels"
            className="h-12 min-h-12 text-base"
            value={draft.labels.join(", ")}
            autoComplete="off"
            onChange={(event) =>
              onChange({
                ...draft,
                labels: event.target.value
                  .split(",")
                  .map((label) => label.trim())
                  .filter((label) => label.length > 0),
              })
            }
          />
        </Field>
        <Field id="issue-steps" label="Steps to reproduce">
          <Textarea
            id="issue-steps"
            data-testid="issue-steps"
            className="min-h-24 text-base"
            value={draft.steps.join("\n")}
            onChange={(event) => onChange({ ...draft, steps: event.target.value.split("\n") })}
          />
        </Field>
        <Field id="issue-expected" label="Expected">
          <Textarea
            id="issue-expected"
            className="min-h-20 text-base"
            value={draft.expected}
            onChange={(event) => onChange({ ...draft, expected: event.target.value })}
          />
        </Field>
        <Field id="issue-actual" label="Actual">
          <Textarea
            id="issue-actual"
            className="min-h-20 text-base"
            value={draft.actual}
            onChange={(event) => onChange({ ...draft, actual: event.target.value })}
          />
        </Field>
      </div>
    </section>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}
