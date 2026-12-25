# INTELLECT-4 RLM Studio: PLAN

Sources (read 2026-12-25, ~11:20 AM IST):

- OpenRouter model page: https://openrouter.ai/prime-intellect/intellect-4
- OpenRouter models API: `GET https://openrouter.ai/api/v1/models`, `GET https://openrouter.ai/api/v1/models/prime-intellect/intellect-4/endpoints` (and the `:free` variant)
- OpenRouter docs: API overview (Chat Completions response shape, finish reasons) https://openrouter.ai/docs/api-reference/overview ; reasoning tokens (`reasoning.effort`, `reasoning_details`) https://openrouter.ai/docs/guides/best-practices/reasoning-tokens ; tool calling https://openrouter.ai/docs/guides/features/tool-calling
- Hugging Face model card: https://huggingface.co/PrimeIntellect/INTELLECT-4 and license https://huggingface.co/PrimeIntellect/INTELLECT-4/raw/main/LICENSE
- Prime Intellect blog: https://www.primeintellect.ai/blog/intellect-4 (18 Dec 2026)
- Technical report: arXiv 2612.35428, "INTELLECT-4: Technical Report" (submitted 21 Dec 2026, 18:33 UTC = 22 Dec 2026, 12:03 AM IST), sections 3.1.3 and Appendix G
- Posts: https://x.com/PrimeIntellect/status/2135767386313920833 (23 Dec 2026, 16:00 UTC = 9:30 PM IST; quotes the launch post) and https://x.com/askalphaxiv/status/2135816366469116233 (23 Dec 2026, 19:14 UTC = 24 Dec 2026, 12:44 AM IST)

## Goal

A workbench for **INTELLECT-4** that shows how a recursive language model (RLM) works: the model writes Python in a persistent kernel, keeps intermediate results in variables, starts sub-agents for subtasks, and compacts its context. The user picks a multi-step preset (cross-document synthesis, structured data audit, parallel code triage) or writes a custom prompt, picks a reasoning effort (low/high/max), and watches kernel steps, a variable inspector, a context-compaction meter and an animated sub-agent call tree. Replay mode needs no key and plays hand-authored traces. Live mode uses the user's own OpenRouter key.

## Verified facts

### Model

- OpenRouter id **`prime-intellect/intellect-4`**, canonical slug `prime-intellect/intellect-4-20261218`, Hugging Face id `PrimeIntellect/INTELLECT-4`, open weights. Created 19 Dec 2026, 02:07 UTC = 7:37 AM IST; the OpenRouter page says "Released Dec 19, 2026".
- 284B total / 13B active MoE, post-trained from DeepSeek-V4-Flash-Base. Text only. Context 1,048,576 tokens; max completion 131,072 tokens.
- Price on OpenRouter: **$0.10 / 1M input**, **$0.40 / 1M output**, cache read $0.01 / 1M. One provider: PrimeIntellect (mxfp8).
- A free variant **`prime-intellect/intellect-4:free`** exists ($0 / $0). The demo uses the paid id from the brief; the free id can be a later option.
- **Reasoning:** `reasoning.mandatory: true`, `supported_efforts: ["max", "high", "low"]`, `default_effort: "max"`. So the toggle is exactly low / high / max, and reasoning cannot be turned off.
- Supported parameters include `reasoning`, `reasoning_effort`, `include_reasoning`, `tools`, `tool_choice`, `parallel_tool_calls`, `response_format`, `structured_outputs`, `max_tokens`, `temperature`, `top_p`. Defaults: temperature 1, top_p 0.95 (also the card's recommended sampling).
- License: **MIT**, "Copyright (c) 2026 Prime Intellect" (HF `LICENSE`).

### Request and response shape (OpenRouter, OpenAI-compatible)

- `POST https://openrouter.ai/api/v1/chat/completions`, headers `Authorization: Bearer $OPENROUTER_API_KEY`, `Content-Type: application/json`. Also listed: `/api/v1/completions`, `/api/v1/messages`, `/api/v1/responses`.
- Body: `{ model: "prime-intellect/intellect-4", messages: [...], tools?: [...], tool_choice?: ..., reasoning?: { effort: "low" | "high" | "max" }, max_tokens?, temperature?, top_p? }`. The top-level `reasoning_effort` is also a supported parameter.
- Response: `choices[0].message` with `content`, `reasoning` (reasoning text), `reasoning_details[]`, and `tool_calls[]` of `{ id, type: "function", function: { name, arguments } }`; `choices[0].finish_reason` normalized to `tool_calls`, `stop`, `length`, `content_filter` or `error`; `usage` with `prompt_tokens`, `completion_tokens`, `total_tokens`, `prompt_tokens_details.cached_tokens`, `completion_tokens_details.reasoning_tokens`, and `cost`.
- Tool results go back as `{ role: "tool", tool_call_id, content }`. When continuing a tool loop, pass the assistant turn back with its `reasoning_details` unmodified (OpenRouter reasoning guide).
- CORS: `OPTIONS /api/v1/chat/completions` from `Origin: http://localhost:5173` returned 204 with `access-control-allow-origin: *` and `Authorization` allowed, so the browser can call it directly with the user's key.
- Without credentials the endpoint returns 401 `{"error":{"message":"No cookie auth credentials found","code":401}}`. No live call was made during planning (no key), so response details for this specific model are from the docs and model metadata, not from a captured response.

### Where the RLM behavior lives

- The model card: "It acts by writing Python in a persistent kernel. It calls tools from code, compacts its own context to work past the context window, and delegates subtasks to sub-agents. We recommend trying it out in Prime Agent, our RLM harness." Harness row: "Prime Agent (native RLM)". The card's standalone option is plain chat completions on Prime Inference.
- The report: INTELLECT-4 "is co-trained natively for Prime Agent", trained in nano-rlm. "The model sees only two native tools: `ipython`, which runs Python code, and `wait`". "All other tools are Python functions inside the persistent kernel". Sub-agents start with `rlm.agent.spawn(task, name, persistent)`; compaction is done by the harness engine, which asks the model for a handoff summary.
- OpenRouter exposes the model through chat completions with ordinary function tools. Nothing in the OpenRouter metadata or docs provides a Python kernel, compaction or sub-agents.
- **Conclusion: the Python kernel, context compaction and sub-agent behavior come from the harness (Prime Agent / nano-rlm), not from the plain OpenRouter API.** Over OpenRouter the model returns text, reasoning and tool calls for whatever tools the caller defines. Whether INTELLECT-4 reliably drives a custom harness's tools over OpenRouter is unverified.

## Honest design

- **Two clearly separated layers in the UI:**
  - **Model:** INTELLECT-4 via OpenRouter. Its reasoning text, its tool-call requests and its final answer.
  - **Demo harness:** this app's own small RLM-style loop. It is **not Prime Agent**. Label it "demo harness (not Prime Agent)".
- The demo harness defines three function tools for the model: `run_python` (code for the persistent kernel), `spawn_subagent` (task, name) and `compact_context` (asks the model to write a handoff summary). The system prompt explains the RLM loop in plain words. These tool names are the demo's own; they are not claimed to be Prime Agent's `ipython` / `rlm.agent.spawn` interface.
- **Kernel:** a persistent Python process per agent, run by a small local Bun server, with a timeout, output cap, no network assumptions, and the process group killed on timeout. It is a local subprocess, not a security sandbox; say "local Python kernel" and restrict it to the bundled sample data. If Python 3 is not available, fall back to a JS-simulated kernel and label it **"simulated kernel (JavaScript)"**. Never present simulated kernel output as Python output.
- **Replay mode (default, no key):** plays bundled trace fixtures. Label every trace, kernel step, variable, compaction and sub-agent node **"replay fixture (hand-authored)"** unless it was captured from a real run, in which case label it "recorded INTELLECT-4 run via OpenRouter" and keep the raw responses. Never label a fixture as live.
- **Live mode (user enters an OpenRouter key):** real calls to `prime-intellect/intellect-4`. Label model output "live INTELLECT-4 via OpenRouter" and harness actions "demo harness". The key is held in memory only (not localStorage), never logged, never put in a URL, never committed, and cleared by "Forget key". On 401/402/403/404/429 or a network error, show the error and offer replay; never swap in a fixture labeled live.
- Token and cost figures in live mode come from `usage` and are labeled "from OpenRouter usage"; in replay they are part of the fixture and labeled hand-authored.
- Benchmark numbers (for example 64.3% on APEX-Agents, "beats DeepSeek's own post-trained Flash model on 13 of 14") are Prime Intellect's claims, measured in Prime Agent. If shown, tag them "Prime Intellect claim (Prime Agent harness)".
- Credit: "INTELLECT-4 weights by Prime Intellect, MIT License." Link the model card, blog and report. Say the demo is unofficial and not affiliated with Prime Intellect.

## Single-user MVP

In:

- Header: title, run command `cd apps/intellect-4-rlm-studio && bun install && bun run dev`, mode switch (Replay default / Live), credit and license line.
- Presets: **Cross-document synthesis**, **Structured data audit**, **Parallel code triage**, each with small bundled sample data (hand-written for this demo, CC0), plus **Custom prompt**.
- Reasoning-effort toggle: low / high / max (default max, the model's default).
- Kernel steps panel: each `run_python` call with code, stdout/result, errors, duration.
- Variable inspector: names, types and short reprs of kernel variables after each step.
- Context-compaction meter: estimated context tokens against a small demo budget, with compaction events and the handoff summary shown. Label the budget "demo budget" (not the model's 1M window).
- Sub-agent call tree: animated tree that fans out when sub-agents are spawned and merges back when they report; each node shows status and its own kernel steps.
- Final answer panel with the source label (replay fixture / live).
- One root README Demos row.

Out: Prime Agent integration, MCP tools, web search, persistent sub-agents, inbox/steer/watch features, file editing tools, the free variant toggle, deployment, weakening bunfig.

## Architecture

```
Browser (Vite + React + TS + shadcn/ui)
  ModeSwitch + KeyField (memory only)   PresetPicker   EffortToggle (low/high/max)
  KernelSteps   VariableInspector   CompactionMeter   SubagentTree   FinalAnswer
  replay/player.ts        plays fixture events on a timeline
  live/openrouter.ts      chat completions client, tool loop, reasoning_details passthrough
        │ POST /api/kernel/exec { sessionId, code }      (live mode only)
        ▼
Bun server (server/index.ts)
  persistent python3 subprocess per agent session; timeout; output cap; kill process group
  origin check; body limit
shared/
  harness.ts     tool schemas (run_python, spawn_subagent, compact_context), loop limits
  trace.ts       trace event types shared by fixtures and live runs
  labels.ts      replay / live / demo harness labels
fixtures/
  cross-document-synthesis.json, structured-data-audit.json, parallel-code-triage.json
  LICENSES.md    "Generated for this demo, CC0. Hand-authored; not captured from INTELLECT-4."
samples/         small documents, CSV/JSON tables, code snippets for the presets
```

Loop limits: max steps per agent, max sub-agent depth (2) and count, max compactions, overall timeout. Sub-agents run their own loop with their own kernel session.

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn/ui**: one-screen workbench; reuse pins from `apps/geist-mono-highlight-lab` or `apps/raven-trajectory-eval`.
- **Bun.serve + python3 subprocess**: local persistent kernel for live mode.
- **OpenRouter Chat Completions via `fetch`**: no SDK needed.
- **zod**: validate model responses, tool arguments and fixtures.
- **Playwright** (pinned as in sibling apps): screenshot and mp4 capture of replay mode.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install); write `bunfig.toml` with `minimumReleaseAge = 259200` before `bun install`. Prove install and build.
2. Trace event types, presets, sample data, hand-authored fixtures, replay player with labels.
3. Panels: kernel steps, variable inspector, compaction meter, animated sub-agent tree, final answer.
4. Kernel server: persistent python3 sessions, timeout and process-group kill, variable snapshot, JS fallback labeled simulated.
5. Live mode: OpenRouter client, tool loop, sub-agents, compaction, effort toggle, key handling, error mapping.
6. Tests, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout, the first `bun install && bun test` must pass. **No test may run `bun run build`, start the dev server, or call the network under the default 5 s timeout.** Kernel tests use a short Python snippet and a short timeout; if Python is missing they test the labeled JS fallback.
- Cover: fixture schema and replay ordering; replay labels present on every fixture-derived item; tool argument validation; loop limits (steps, depth, count); compaction meter math against the demo budget; sub-agent tree build (fan-out and merge); kernel variable snapshot; kernel timeout kills the process group; OpenRouter request body (model id, `reasoning.effort`, tools) and response parsing (reasoning, tool_calls, usage) using stubbed `fetch`; error mapping; key never written to storage, logs, URLs or fixtures.

## Acceptance criteria (cloud agent)

- `cd apps/intellect-4-rlm-studio && bun install && bun run dev` works with no key, in replay mode.
- In a fresh worktree of the PR head, delete `dist/` and `node_modules/`, then run `bun install && bun test` as the first run; repeat at least 3 times; all pass. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch **only** `apps/intellect-4-rlm-studio/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**. No API keys in the repo.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of replay mode: pick a preset, change reasoning effort, play the trace through kernel steps, variable inspector, compaction meter and the sub-agent tree fanning out and merging back. The first frames must not be white or blank, and extracted frames must have no black or blank panels.
- Honest labels: fixtures say "replay fixture (hand-authored)"; the harness says "demo harness (not Prime Agent)"; live output says live; benchmark numbers are Prime Intellect claims; credit and MIT license note present.

## Deferred

Live run with a real key, recorded real traces, free variant, Prime Agent comparison, deployment.

## Post notes

Honest framing: replay fixtures are hand-authored; the RLM loop shown is the demo's own harness, not Prime Agent; live mode needs the user's OpenRouter key. Credit Prime Intellect; weights MIT.
