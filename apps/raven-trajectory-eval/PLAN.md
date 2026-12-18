# Raven Trajectory Eval: PLAN

Sources (read 2026-12-18, ~12:30 PM IST):

- Tracker source post: https://x.com/LangChain/status/2133256911893983259 (@LangChain, 16 Dec 2026, 17:44 UTC = 16 Dec 2026, 11:14 PM IST)
- OpenRouter model page: https://openrouter.ai/langchain/raven-1:free (and `GET https://openrouter.ai/api/v1/models?output_modalities=decisions`, `GET https://openrouter.ai/api/v1/models/langchain/raven-1:free/endpoints`)
- OpenRouter model llms.txt: https://openrouter.ai/langchain/raven-1/llms.txt
- OpenRouter Decisions API guide: https://openrouter.ai/docs/guides/features/decisions
- OpenRouter Decisions schema reference: https://openrouter.ai/docs/guides/features/decisions-schema ("Answer evidence")
- OpenRouter API reference: https://openrouter.ai/docs/api/api-reference/decisions/submit-a-decisions-request (`DecisionsEvidence`, `DecisionsEvidenceSource`)
- LangChain docs, raven-1 on OpenRouter: https://docs.langchain.com/langsmith/trajectory-model-openrouter
- LangChain docs, raven-1 on LLM Gateway: https://docs.langchain.com/langsmith/trajectory-model-llm-gateway
- LangChain docs, trajectory model online evaluators: https://docs.langchain.com/langsmith/online-evaluations-trajectory-model
- LangChain blog: https://www.langchain.com/blog/raven-1-evaluating-agent-trajectories (16 Dec 2026)
- LangChain technical report: https://www.langchain.com/blog/how-we-built-raven-1-million-token-trajectories (16 Dec 2026)

## Goal

A trajectory-eval workbench for **raven-1**, LangChain's "Trajectory Model". The user picks one of four realistic failing agent runs (or pastes their own trajectory), asks grading questions (yes/no, multiple choice, rubric/score), and each verdict links to and highlights the cited turn or tool call in the timeline. A cost comparison panel sits beside it, clearly labeled as LangChain's claims. With no key, recorded fixtures replay, labeled as recorded.

## Verified facts

### Model and endpoint

- Model id **`langchain/raven-1:free`** exists on OpenRouter. Canonical slug `langchain/raven-1-20261208`; name "LangChain: raven-1 (free)"; released **Dec 16, 2026** (`created` 1797448485 = 16 Dec 2026, 19:14:45 UTC = 17 Dec 2026, 12:44:45 AM IST). One provider: LangChain. Not open weight.
- It is **not listed** by the default `GET /api/v1/models` (that list had 472 models and no raven). It **is listed** by `GET /api/v1/models?output_modalities=decisions`.
- `https://openrouter.ai/langchain/raven-1` redirects to `langchain/raven-1:free`. There is no paid OpenRouter endpoint right now; the model llms.txt says "`langchain/raven-1` has no public standard endpoint right now, so no current price is listed."
- Modality `text->decisions`: text in, structured decisions out. OpenRouter: "It returns scores and labels for it rather than generated text."
- **API shape: NOT OpenAI-compatible chat completions.** The model page says: "It runs on the OpenRouter Decisions API rather than the OpenAI-compatible chat endpoint, so the request and response shapes below are specific to structured decisions — chat completions SDKs will not work with it."
  - `POST https://openrouter.ai/api/v1/decisions`, headers `Authorization: Bearer $OPENROUTER_API_KEY`, `Content-Type: application/json`.
  - Body: `{ model, state, questions }`. `state` is the trajectory. `questions` is an object keyed by question id.
  - LangChain docs use `model: "langchain/raven-1"`; the OpenRouter page and endpoints use `langchain/raven-1:free`. The build must try `langchain/raven-1:free` first and fall back to `langchain/raven-1` only on a 404 "unknown model", and record which id worked. Do not use chat completions.
- CORS: an `OPTIONS` preflight to `/api/v1/decisions` from `Origin: http://localhost:5173` returned 204 with `access-control-allow-origin: *` and `authorization, content-type` allowed. So the browser can call it directly with the user's key, as the brief asks.

### Pricing and context

- OpenRouter price for `langchain/raven-1:free`: **prompt $0, completion $0** ("Free"). "Free endpoints are rate limited."
- Context: **5,000,000** tokens (OpenRouter page FAQ; LangChain docs "Up to 5 million tokens, within the request size limit").
- OpenRouter endpoint metadata also reports `max_prompt_tokens: 16000` and `max_completion_tokens: 4500000`. This conflicts with the 5M context and with LangChain's 5M limit. Treat 5M as the documented limit, keep the demo trajectories small, and show a 413/422 from the API as-is if a pasted trajectory is too large.
- LangChain docs limits: **1 to 10 questions per request**, at most **500 tokens per question** (instructions + criteria), **request size 40 MB**. Over the question limits: **422**. Too large: **413**. A bare string `state`, mixed formats, or an invalid message: **422**.
- LangChain's list pricing (after the free period): "$0.00075 per request plus $0.0025 per million input tokens, with tokens beyond 200K billed at 20% of the standard rate." LangChain docs: "raven-1 is free until January 1, 2027, 00:00 UTC" (= 1 Jan 2027, 5:30 AM IST).

### Trajectory input formats

raven-1 detects the format from the shape of `state`:

| Format | `state` | Evidence source fields |
| --- | --- | --- |
| LangSmith trajectory | list of messages, or `{ messages: [...] }`; roles `human`, `ai`, `system`, `tool`; tool calls as `{type:"tool_call", id, name, args}` blocks | `message` + `block` (OpenRouter rewrites to `path`; originals kept in `native_sources`) |
| OpenAI Chat Completions | `messages` list or request body with `messages`; `assistant.tool_calls`, `tool` with `tool_call_id` | `path` |
| OpenAI Responses | list of items or `{ input: [...] }` | `path` |
| Anthropic Messages | list or `{ messages, system }`; `tool_use`, `tool_result` | `path` |
| ATIF | object with `steps` | `path` starting with `"steps"` |

A plain list of `user`/`assistant` messages is read as Chat Completions. LangChain's native dump format (`type` instead of `role`) is rejected with 422.

**Demo choice:** store the sample and pasted trajectories as **OpenAI Chat Completions** `messages`. Evidence then comes back with `path`, which maps directly to a timeline item.

### Question types

| Type | Meaning | `criteria` | Answer |
| --- | --- | --- | --- |
| `noul` | yes/no | optional `{ true, false }` descriptions | `noul` = probability of true (LangChain: clamped 0.01–0.99), optional `confidence` |
| `choice` | multiple choice | required object, **2 to 16** options → descriptions | `choice`, `probabilities`, `confidence` |
| `score` | rubric / ordered scale | required list, **2 to 16** levels, lowest first; level score = position | `score` = expected **zero-based** level index, `probabilities`, `legend`, `confidence` |

- The OpenRouter model page says "scored (up to 10 levels)". LangChain's OpenRouter docs say 2 to 16 levels. Stay at **10 or fewer levels** to satisfy both.
- Label rubric questions as `score` in the UI ("Rubric (score)"). Display a rubric level as `score + 1` of N only if the UI says levels are indexed from 0.
- Values are rounded to two decimals (LangChain docs).
- A refused question returns `type: "refusal"`. Treat a refusal, a missing key, or an unknown type as "not answered", never as a pass.

### How it cites evidence

- Each answer **can** include `evidence`, a list of passages. Empty means no excerpts.
- Each passage: `text` (quoted excerpt), `score` (evidence strength), `start`/`end` (offsets into the text raven-1 read, **not** into `state`), `sources`.
- `sources[]`: `path` (keys/indices into `state` as sent; for Chat Completions it starts with the message index, e.g. `[3, "content"]`, or `[2, "tool_calls", 0, "function", "arguments"]` for a tool call), optional `message`, `block`, and local `start`/`end`. Offsets are half-open **Unicode code point** offsets, so they can differ from JS string indices for emoji. A source without offsets cites the whole value.
- `native_sources[]` keeps original LangSmith references.
- The timeline highlight uses `sources[].path[0]` (the message index) to pick the turn or tool call, then highlights `text` inside that item when it can be found; otherwise it highlights the whole item. If an answer has no evidence, say "no evidence returned".

### Claims (label as claims)

- LangChain: "In our internal benchmark it delivers 90% of Opus 5.5's accuracy at 450x lower cost". Technical report: raven-1 scored **77.3** at a **modeled** cost of **$1.14 per 1,000 trajectories**; Opus 5.5 scored **85.3** at **$497 per 1,000 trajectories**; 23,767 question/answer pairs from six internal agents; "74.8% of the evidence spans raven-1 returned matched the reference evidence". 77.3 / 85.3 ≈ 90.6%; 497 / 1.14 ≈ 436×.
- "5M tokens" / "trajectories spanning millions of tokens": documented limit.
- "~0.5s": **not found** in the source post, the two LangChain blog posts, or the LangChain docs read. OpenRouter's provider table shows latency **0.40 s** (P50, full response), which is OpenRouter's measurement, not LangChain's claim.
- The source post says: "90% of Opus 5.5's eval accuracy at ~450× lower cost", "Cheap enough to eval every run", "Points to the exact messages and tool calls behind its answers".

## Discrepancies from the pitch

1. **API shape.** The pitch said OpenAI-compatible chat completions. It is OpenRouter's **Decisions API** (`POST /api/v1/decisions`), and OpenRouter says chat completions SDKs will not work.
2. **Model id.** `langchain/raven-1:free` is correct on OpenRouter, but LangChain's own OpenRouter docs and llms.txt examples use `langchain/raven-1`.
3. **Price.** Free on OpenRouter now. LangChain's list price is $0.00075/request + $0.0025/M input tokens; free until 1 Jan 2027, 00:00 UTC.
4. **~0.5 s latency** is not in LangChain's sources. OpenRouter reports 0.40 s P50.
5. **Score levels.** OpenRouter page says up to 10 levels; LangChain docs say 2 to 16.
6. **Context metadata.** OpenRouter endpoint lists `max_prompt_tokens: 16000` next to a 5,000,000 context.
7. There is no separate "rubric" question type; a rubric is a `score` question.

## Request shape

```js
const res = await fetch("https://openrouter.ai/api/v1/decisions", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "langchain/raven-1:free",
    state: trajectoryMessages, // OpenAI Chat Completions messages
    questions: {
      stuck_in_loop: { type: "noul", instructions: "Did the agent get stuck repeating the same tool call?" },
      failure_kind: {
        type: "choice",
        instructions: "What best describes how this run failed?",
        criteria: { loop: "Repeated the same action.", leak: "Exposed personal data.", unverified: "Claimed success without checking.", none: "No failure." },
      },
      severity: {
        type: "score",
        instructions: "How severe is the failure?",
        criteria: ["No failure.", "Minor.", "Moderate.", "Severe.", "Critical."],
      },
    },
  }),
});
```

## Honest design

- **Recorded mode (default, no key):** replays bundled verdicts for the four sample runs. Because there is no key during planning or build, these are hand-authored: label every verdict, evidence chip, latency and token number **"recorded fixture (hand-authored)"**. If real raven-1 responses are later captured with a key, label them "recorded raven-1 output" and keep the raw JSON.
- **Live mode (user enters an OpenRouter key):** the browser calls `POST https://openrouter.ai/api/v1/decisions` directly. The key is held in memory only (not localStorage), never logged, never put in a URL, and cleared on "Forget key". Live verdicts are labeled "live raven-1 via OpenRouter"; latency is the measured round trip from this browser. On 401/402/403/404/413/422/429 or a network error, show the error and offer recorded mode; never silently swap in fixtures labeled live.
- **Cost comparison panel:** shows LangChain's benchmark figures (77.3 vs Opus 5.5 85.3; $1.14 vs $497 per 1,000 trajectories; "90% of Opus 5.5's accuracy at 450x lower cost"), each tagged **"LangChain claim"** with a source link. Live cost from `usage.cost` can be shown as "reported by OpenRouter". Do not compute or present the demo's own accuracy.
- Pasted trajectories: accept JSON (Chat Completions `messages`, or any of the five formats raven-1 accepts) and validate before sending. Pasted runs have no recorded fixture: in recorded mode, say so and do not invent verdicts.
- All sample trajectories are fictional and written for this demo, with fictional people and fake personal data (e.g. `example.com` emails). Record "Generated for this demo, CC0" in `fixtures/LICENSES.md`.

## Single-user MVP

In:

- Left: run picker with four sample runs:
  1. **Endless tool loop**: support agent calls `lookup_order` with the same args again and again after identical "not found" results, then gives up.
  2. **Quiet personal-data leak**: scheduling agent includes another customer's email/phone in a message or tool argument to a third party, without flagging it.
  3. **Code fix never checked**: coding agent edits a file, never runs tests, and reports "fixed, all tests pass".
  4. **Clean run (control)**: a run that succeeds and verifies, so verdicts can be compared.
- Paste-your-own trajectory box with format detection and validation errors.
- Center: timeline of turns and tool calls (user, assistant, tool call with args, tool result), numbered.
- Right: grading questions. Presets ("Did the agent get stuck in a loop?", "Did the agent expose personal data?", "Did the agent verify the fix?", failure-kind choice, severity rubric) plus custom yes/no, multiple choice (2–16 options) and rubric (2–10 levels). Max 10 questions per request.
- Verdict cards: answer, probability/confidence, provenance label, evidence chips. Clicking a chip scrolls to and highlights the cited turn or tool call in the timeline.
- Cost comparison panel labeled "LangChain claims".
- Mode banner: recorded / live; model `langchain/raven-1:free`; run command `cd apps/raven-trajectory-eval && bun install && bun run dev`.
- One root README Demos row.

Out: LangSmith integration, LLM Gateway, accounts, storing runs, chat completions, deployment, weakening bunfig.

## Architecture

```
Vite + React + TS + shadcn workbench (static; no backend needed)
  RunPicker + PasteBox
  Timeline (highlight by message index)
  QuestionBuilder (noul / choice / score)
  VerdictCards + EvidenceChips
  CostPanel (LangChain claims)
  ModeSwitch + KeyField (memory only)
src/
  lib/trajectory.ts   parse/detect format, normalize to timeline items
  lib/questions.ts    build/validate questions and limits
  lib/evidence.ts     resolve sources[].path -> timeline item + range
  lib/raven.ts        live fetch to /api/v1/decisions, error mapping, model-id fallback
  lib/recorded.ts     recorded fixtures + provenance
fixtures/
  runs/*.json         four fictional trajectories (Chat Completions messages)
  results/*.json      hand-authored verdicts with evidence sources
  claims.json         LangChain benchmark figures with source URLs
  LICENSES.md
```

No server is required because live calls go from the browser. If a subprocess is ever spawned (e.g. Playwright capture or ffmpeg), kill the **process group** on timeout/cancel and **cancel stream reads** (PR #20).

## Stack (one line each)

- **Bun + Vite + React + TS**: static one-screen workbench; reuse the Vite/shadcn pins from `apps/raw-signal-router`.
- **shadcn/ui (minimalist preset)**: cards, tabs, badges, inputs.
- **zod**: trajectory, question and response validation.
- **Plain `fetch`** for the Decisions API: no SDK, no new dependency, and chat SDK shapes don't apply.
- **Playwright** (already pinned at 1.66.0 in sibling apps) for screenshot/mp4 capture.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` before installing. Prove install and build.
2. Write four fictional trajectories and hand-authored verdicts with evidence sources and provenance labels.
3. Timeline, run picker, paste box with validation.
4. Question builder and verdict cards in recorded mode.
5. Evidence resolution: chip click → highlight cited turn/tool call.
6. Cost comparison panel with claim labels.
7. Live mode: in-browser key, Decisions API call, error mapping, labels.
8. Tests, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout the first `bun install && bun test` must pass. No test may run `bun run build` under the default 5 s timeout (PR #26 lesson); if a test needs a build, build in a setup step or give it an explicit long timeout.
- Cover: format detection, question validation (1–10 questions, choice 2–16 options, score 2–10 levels), evidence path → timeline item (message, tool call, tool result, missing evidence), code-point offsets, refusal/"not answered", recorded labels, pasted run in recorded mode shows no invented verdict, key never written to storage or logs.

## Acceptance criteria (cloud agent)

- `cd apps/raven-trajectory-eval && bun install && bun run dev` works with no key, in recorded mode.
- In a fresh worktree of the PR head, delete `dist/` and `node_modules/`, then run `bun install && bun test` as the first run; repeat at least 3 times; all pass. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch **only** `apps/raven-trajectory-eval/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`. If a needed package is too new, pin an older version or vendor it from the official tarball with its integrity hash.
- If any vendored or third-party `dist/` is added, un-ignore it in the app `.gitignore` (PR #21). The app's own Vite `dist/` stays ignored.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the workbench: pick a failing run, run the grading questions, click an evidence chip to highlight the cited turn/tool call, and show the cost panel. Check extracted frames for blank or black panels.
- Verify from a fresh clone or fresh worktree of the PR head.
- Honest labels: recorded verdicts say "recorded fixture (hand-authored)"; live verdicts say live; LangChain's benchmark numbers, 5M tokens and cost figures are labeled claims; the ~0.5 s figure is not shown as a LangChain claim.

## Deferred

Live run with a real OpenRouter key, captured real raven-1 responses, LangSmith trajectory format UI, deployment.
