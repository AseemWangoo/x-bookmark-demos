import { expect, test } from "bun:test";

import { NO_EVIDENCE } from "../src/lib/labels.ts";
import { evidenceNoteFor } from "../src/lib/answers.ts";
import { highlightRange, resolveEvidenceSource } from "../src/lib/evidence.ts";
import { SAMPLE_RUNS, recordedResult } from "../src/lib/recorded.ts";
import { renderedText, timelineFromState } from "../src/lib/trajectory.ts";

const messages = [
  { role: "system", content: "Be brief." },
  { role: "user", content: "Look up order NW-1." },
  {
    role: "assistant",
    content: "Looking it up.",
    tool_calls: [{ id: "c1", type: "function", function: { name: "lookup_order", arguments: "{\"order_id\":\"NW-1\"}" } }],
  },
  { role: "tool", tool_call_id: "c1", content: "not found" },
];

test("paths resolve to the message, the tool call, and the tool result", () => {
  const items = timelineFromState(messages);
  const turn = resolveEvidenceSource({ path: [1, "content"] }, items);
  expect(turn?.kind).toBe("turn");
  expect(turn?.role).toBe("user");
  const call = resolveEvidenceSource({ path: [2, "tool_calls", 0, "function", "arguments"] }, items);
  expect(call?.kind).toBe("tool_call");
  expect(call?.title).toContain("lookup_order");
  const result = resolveEvidenceSource({ path: [3, "content"] }, items);
  expect(result?.kind).toBe("tool_result");
  expect(result?.body).toBe("not found");
});

test("a missing path does not invent a timeline item", () => {
  const items = timelineFromState(messages);
  expect(resolveEvidenceSource({ path: [9, "content"] }, items)).toBeNull();
  expect(resolveEvidenceSource({ path: [] }, items)).toBeNull();
  expect(evidenceNoteFor([], 0)).toBe(NO_EVIDENCE);
});

test("code-point offsets highlight an emoji that JS indexes split", () => {
  const body = "ab😀cd";
  const range = highlightRange(body, "😀", 2, 3);
  expect(range).not.toBeNull();
  expect(body.slice(range!.start, range!.end)).toBe("😀");
  expect(body.slice(2, 3)).not.toBe("😀");
});

test("every recorded evidence path resolves and the quote is in that item", () => {
  for (const run of SAMPLE_RUNS) {
    const items = timelineFromState(run.messages);
    const fixture = recordedResult(run.id);
    expect(fixture).toBeDefined();
    for (const [id, answer] of Object.entries(fixture!.answers)) {
      if (answer.type === "refusal" || !("evidence" in answer) || !answer.evidence) continue;
      for (const passage of answer.evidence) {
        for (const source of passage.sources ?? []) {
          const item = resolveEvidenceSource(source, items);
          expect(item, `${run.id} ${id} ${JSON.stringify(source.path)}`).not.toBeNull();
          expect(renderedText(item!)).toContain(passage.text);
        }
      }
    }
  }
});
