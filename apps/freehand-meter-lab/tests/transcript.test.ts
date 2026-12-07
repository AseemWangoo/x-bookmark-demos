import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { createTranscript, loadIfEdited, userItem, writeTranscript } from "../server/transcript.ts";

describe("transcript", () => {
  test("a valid prune shrinks items and keeps the mid-turn tail", () => {
    const directory = mkdtempSync(join(tmpdir(), "freehand-transcript-"));
    const state = createTranscript([
      userItem("task"),
      userItem("dump a"),
      userItem("dump b"),
      userItem("dump c"),
    ]);
    writeTranscript(directory, state);
    state.items.push(userItem("tool call still in this turn"));
    state.items.push(userItem("tool result still in this turn"));
    writeFileSync(join(directory, "transcript.json"), `${JSON.stringify({ items: [userItem("task"), userItem("kept")] }, null, 1)}\n`);
    const edit = loadIfEdited(directory, state);
    expect(edit.adopted).toBe(true);
    expect(edit.before).toBe(4);
    expect(edit.edited).toBe(2);
    expect(edit.tail).toBe(2);
    expect(state.items).toHaveLength(4);
    expect(state.items[0]).toEqual(userItem("task"));
    expect(state.items[1]).toEqual(userItem("kept"));
    expect(state.items[2]).toEqual(userItem("tool call still in this turn"));
    expect(edit.note).toContain("4 -> 2 items");
    expect(edit.note).toContain("the 2 items of the current turn were appended");
  });

  test("a malformed transcript.json keeps the previous items", () => {
    const directory = mkdtempSync(join(tmpdir(), "freehand-transcript-"));
    const state = createTranscript([userItem("keep me"), userItem("and me")]);
    writeTranscript(directory, state);
    const previous = state.items.map((item) => structuredClone(item));
    writeFileSync(join(directory, "transcript.json"), "{");
    const broken = loadIfEdited(directory, state);
    expect(broken.adopted).toBe(false);
    expect(broken.changed).toBe(true);
    expect(state.items).toEqual(previous);
    expect(broken.note).toContain("previous transcript is used");

    writeFileSync(join(directory, "transcript.json"), JSON.stringify({ items: [1, 2, 3] }));
    const numbers = loadIfEdited(directory, state);
    expect(numbers.adopted).toBe(false);
    expect(state.items).toEqual(previous);
    expect(numbers.note).toContain("previous transcript is used");
  });
});
