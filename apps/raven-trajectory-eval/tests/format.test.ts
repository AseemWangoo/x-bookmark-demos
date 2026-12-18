import { expect, test } from "bun:test";

import { SAMPLE_RUNS } from "../src/lib/recorded.ts";
import { detectFormat, parseTrajectoryText } from "../src/lib/trajectory.ts";

test("sample runs are OpenAI Chat Completions messages", () => {
  for (const run of SAMPLE_RUNS) {
    const detected = detectFormat(run.messages);
    expect(detected.ok).toBe(true);
    if (detected.ok) expect(detected.format).toBe("openai-chat");
  }
});

test("a plain user/assistant list is Chat Completions", () => {
  const detected = detectFormat([
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ]);
  expect(detected).toMatchObject({ ok: true, format: "openai-chat" });
});

test("a request body with messages is Chat Completions", () => {
  const detected = detectFormat({
    model: "ignored",
    messages: [
      { role: "user", content: "hi" },
      {
        role: "assistant",
        content: null,
        tool_calls: [{ id: "c1", type: "function", function: { name: "lookup", arguments: "{}" } }],
      },
      { role: "tool", tool_call_id: "c1", content: "none" },
    ],
  });
  expect(detected).toMatchObject({ ok: true, format: "openai-chat" });
});

test("LangSmith roles human and ai are a LangSmith trajectory", () => {
  const detected = detectFormat([
    { role: "human", content: "hi" },
    { role: "ai", content: [{ type: "tool_call", id: "1", name: "lookup", args: { q: "a" } }] },
    { role: "tool", content: "nope" },
  ]);
  expect(detected).toMatchObject({ ok: true, format: "langsmith" });
});

test("OpenAI Responses input is detected", () => {
  const detected = detectFormat({
    input: [
      { type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] },
      { type: "function_call", name: "lookup", arguments: "{}", call_id: "c1" },
      { type: "function_call_output", call_id: "c1", output: "ok" },
    ],
  });
  expect(detected).toMatchObject({ ok: true, format: "openai-responses" });
});

test("Anthropic messages with tool_use are detected", () => {
  const detected = detectFormat({
    system: "be careful",
    messages: [
      { role: "user", content: "fix it" },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "edit", input: { path: "a.ts" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "done" }] },
    ],
  });
  expect(detected).toMatchObject({ ok: true, format: "anthropic" });
});

test("an object with steps is ATIF", () => {
  const detected = detectFormat({ steps: [{ action: "edit" }, { action: "test" }] });
  expect(detected).toMatchObject({ ok: true, format: "atif" });
});

test("LangChain native dump using type instead of role is rejected", () => {
  const detected = detectFormat([
    { type: "human", content: "hi" },
    { type: "ai", content: "ok" },
  ]);
  expect(detected.ok).toBe(false);
  if (!detected.ok) expect(detected.error).toContain("type instead of role");
});

test("paste validation reports invalid JSON", () => {
  const detected = parseTrajectoryText("{");
  expect(detected.ok).toBe(false);
  if (!detected.ok) expect(detected.error).toContain("JSON");
});
