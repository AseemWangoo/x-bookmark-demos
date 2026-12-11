import { z } from "zod";

import type { EvidenceSource, IssueDraft } from "./types.ts";

const draftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  steps: z.array(z.string().trim().min(1).max(500)).min(1).max(12),
  expected: z.string().trim().min(1).max(2000),
  actual: z.string().trim().min(1).max(2000),
  labels: z.array(z.string().trim().min(1).max(32)).min(1).max(8),
});

function labelTag(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
}

export function parseIssueText(raw: string): { draft: IssueDraft; parsed: boolean } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const source = fenced?.[1] ?? raw;
  const start = source.indexOf("{");
  const end = source.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const parsed = draftSchema.safeParse(JSON.parse(source.slice(start, end + 1)));
      if (parsed.success) {
        const labels = parsed.data.labels.map(labelTag).filter((label) => label.length > 0);
        return {
          parsed: true,
          draft: {
            ...parsed.data,
            labels: labels.length > 0 ? labels : ["bug"],
          },
        };
      }
    } catch {
      // fall through to the unparsed draft
    }
  }
  const text = raw.trim();
  return {
    parsed: false,
    draft: {
      title: "Issue draft (model text was not JSON)",
      steps: ["Review the model text in Actual and edit this draft."],
      expected: "A JSON issue draft with title, steps, expected, actual, and labels.",
      actual: text.length > 0 ? text.slice(0, 2000) : "The model returned no content.",
      labels: ["bug"],
    },
  };
}

export const emptyDraft: IssueDraft = {
  title: "",
  steps: [],
  expected: "",
  actual: "",
  labels: [],
};

export function formatIssue(draft: IssueDraft): string {
  const steps = draft.steps
    .map((step) => step.trim())
    .filter((step) => step.length > 0)
    .map((step, index) => `${index + 1}. ${step}`)
    .join("\n");
  return [
    draft.title,
    "",
    `Labels: ${draft.labels.join(", ")}`,
    "",
    "## Steps to reproduce",
    steps,
    "",
    "## Expected",
    draft.expected,
    "",
    "## Actual",
    draft.actual,
    "",
    "---",
    "Draft only. Not posted to GitHub.",
  ].join("\n");
}

export function issuePrompt(source: EvidenceSource, frameCount: number): string {
  const evidence =
    source === "clip"
      ? `The images are ${frameCount} frames sampled in time order from a short screen recording. They are still frames, not a video upload.`
      : "The image is one screenshot of a user interface.";
  return [
    "Write a GitHub issue draft for the UI bug visible in the evidence.",
    evidence,
    "Describe only what is visible. Do not invent logs, quotes, or environment details.",
    "Return only JSON with keys title (string), steps (array of strings), expected (string), actual (string), and labels (array of short lowercase tags).",
    "A person will edit the draft. Do not claim it was filed.",
  ].join(" ");
}
