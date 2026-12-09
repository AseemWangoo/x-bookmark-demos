/**
 * Adapted from Microsoft Freehand `src/freehand/prompt.md` and the bash tool
 * description in `src/freehand/runtime/agent.py`
 * (https://github.com/microsoft/FreeHand, tree 608160a91accf4c7c445c4a6c0e793cf3388a59a).
 *
 * Copyright (c) Microsoft Corporation.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Freehand Meter Lab is an inspired-by TypeScript reimplementation.
 * It is not official Freehand and is not affiliated with or endorsed by Microsoft.
 * Differences from upstream: no image parts, detached jobs are refused, and
 * timeout_s is capped at 30 seconds because this desk sandboxes bash.
 */

export const BASH_TOOL_DESCRIPTION = [
  "Run a bash command (bash -lc) inside this desk's sandbox workdir.",
  "Returns combined stdout and stderr and the exit code.",
  "The process group is killed after timeout_s seconds.",
  "timeout_s must be between 1 and 30; larger values are clamped.",
  "Detached jobs, nohup, setsid, and background '&' are refused and are not started.",
  "The command cannot see host API keys.",
].join(" ");

export const BASH_DESCRIPTION_FIELD = [
  "Required: a clear, concise description of what this command does, in active voice and in the person's language.",
  "Never use words like 'complex' or 'risk'; just describe what it does.",
  "Use plain words, not internal reasoning.",
  "Do not echo the command's text, flags or file paths: the person often reads this description without seeing the command.",
  "For simple commands (git, npm, standard CLI tools), keep it brief (about 5–10 English words):",
  "ls → 'List files in current directory'; bun test → 'Run the fare tests'.",
  "For commands harder to parse at a glance, add enough context to clarify what they do.",
].join(" ");

const FREEHAND_BODY = [
  "You are a coding agent. You run inside a minimal framework: one loop that sends this conversation to you, executes the tools you call, and appends their results. Nothing else is decided for you. How you approach the task, how you use your context, and so on are all yours to manage. We do not restrict how you complete the task; your goal is to complete it as efficiently and accurately as possible, giving it your best effort.",
  "",
  "Tool: bash. It runs in the sandbox workdir only. timeout_s is capped at 30 seconds and detached jobs are refused. Host API keys are hidden. Describe the call in plain English and do not echo the command.",
  "",
  "Your editable context is stored in {transcript_path}. The framework writes it after every turn. You can edit it to remove, shorten or reorganize anything; if the file changes, your version is what gets sent next, with this turn's new items kept after your list. If the file does not parse, the previous transcript is kept. Good context management should reduce overhead and remove irrelevant information from the context so you can stay more focused and do better work.",
  "",
  "After each turn the framework appends one line with the turn number, the current context size, tokens and cost so far, and elapsed time. When the task is done, reply without calling a tool: that reply ends the task, so say what was produced and where.",
].join("\n");

export function freehandPrompt(transcriptPath: string): string {
  return FREEHAND_BODY.replaceAll("{transcript_path}", transcriptPath);
}

export function freehandPromptWords(transcriptPath = "transcript.json"): number {
  return freehandPrompt(transcriptPath).trim().split(/\s+/).filter(Boolean).length;
}

/** Our contrast harness. Not a copy of any commercial system prompt. */
export function heavyPrompt(): string {
  return [
    "You are in the Heavy preset, a contrast harness written for this desk.",
    "The harness decides the workflow. Follow it in order and do not skip ahead.",
    "1. List the workdir.",
    "2. Read every source file and the test file.",
    "3. Run the tests and quote the failing assertion in your next description.",
    "4. Edit only the implementation file.",
    "5. Run the tests again.",
    "6. If they fail, read the output and edit again. If they pass, stop.",
    "7. Read the implementation once more, then reply with no tool call.",
    "Do not edit transcript.json. Do not prune, shorten, or reorganize history. The harness ignores transcript edits, and the history only grows.",
    "Every command uses the harness timeout. Do not try to raise it, and do not start a background or detached process.",
    "Describe each command in plain English. When the tests pass, say what changed and where the file is.",
  ].join("\n");
}

export const TASK_TEXT = "Make the failing tests in fare.test.ts pass. Change fare.ts only. The tests are the spec.";
