# Freehand Meter Lab: PLAN

Sources (read 2026-12-07, ~05:20 UTC / 10:50 AM IST):

- Upstream repo: [github.com/microsoft/FreeHand](https://github.com/microsoft/FreeHand) (default branch `main`, tree SHA `608160a91accf4c7c445c4a6c0e793cf3388a59a`, last push `2026-12-06T20:22:24Z`). Homepage: [microsoft.github.io/FreeHand](https://microsoft.github.io/FreeHand/)
- License: packed `LICENSE` (MIT, "Copyright (c) Microsoft Corporation."), README "License" / "Trademarks" sections, `THIRD_PARTY_NOTICES.md` (icons/catalog only; not required for this reimplementation)
- Runtime sources read in full or in the cited spans: `src/freehand/prompt.md` (202 words), `src/freehand/runtime/agent.py` (`tool_specs` / `_tool_specs`, `load_transcript_if_edited`, `tool_bash`, `status_line`), `src/freehand/runtime/compaction.py` (optional; off by default), `src/freehand/meter.py` (terminal UI slam when context shrinks — not the numeric meter), `docs/security.md`, `CHANGELOG.md`, README "The idea" / "Results"
- Paper: Zeng et al., *Freehand: The Bitter Lesson Comes to Agent Harnesses*, arXiv:2612.02442, submitted 1 Dec 2026, PDF + official project page. Cite this paper; do not invent numbers
- PyPI: [`freehand-ai`](https://pypi.org/project/freehand-ai/) JSON `info` / `releases` (this demo does **not** depend on the Python package)
- Vercel docs: [AI SDK with AI Gateway](https://vercel.com/docs/ai-gateway/sdks-and-apis/ai-sdk), [Authentication and BYOK](https://vercel.com/docs/ai-gateway/authentication-and-byok). npm registry `time` for `ai`, `@ai-sdk/gateway`, and the shared Vite/shadcn set (age gate = 3 days = 259200s; checked 2026-12-07T05:20:00Z / 10:50 AM IST)
- In-repo lessons: PR #20 sandbox process-group kill (`apps/ergo-fix-loop/server/sandbox.ts`); PR #21 `.gitignore` dropping a vendored `dist/`

## Goal

A one-screen **TypeScript reimplementation**, inspired by Microsoft Freehand, of a coding-agent loop: **one bash tool** in a throwaway sandbox, a short descriptive runtime prompt, a **self-editable transcript** the model can prune, and a live **token / cost / time meter**. The fixture task is "make these failing tests pass." Commands stream with **plain-English descriptions**. A history panel **shrinks when the model prunes**. A toggle reruns the **same task** under a **heavy-preset** contrast harness so the two meters can be compared side by side.

With no key, the desk plays a **recorded demo** from fixtures. With `AI_GATEWAY_API_KEY`, it can run **live** through the Vercel AI Gateway. Official Freehand has **no sandbox**; this demo **does**, and must say so. Do **not** claim the paper's 11-setting, +5.1, or 49% figures as results of this desk.

## License verdict

**We may borrow and adapt the system prompt and tool descriptions**, under the upstream **MIT License**.

- `LICENSE` is the standard MIT text: "Copyright (c) Microsoft Corporation." It grants the right to use, copy, modify, merge, publish, distribute, sublicense, and/or sell the Software, **provided** that "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software." The grant covers "this software and associated documentation files." `src/freehand/prompt.md` and the bash tool description in `agent.py` are part of that Software.
- **Required credit if we include a substantial portion** of those files (an adapted ~200-word prompt and/or the bash tool schema/description counts): keep the Microsoft copyright line and the MIT permission notice in the app (a `NOTICE` or `CREDITS` file, plus a short header on the adapted prompt file). Also cite the paper in the README (the repo asks for the `zeng2026freehand` BibTeX; that citation is requested, not a substitute for the MIT notice).
- **Trademarks (README):** "Use of Microsoft trademarks or logos in modified versions of this project must not cause confusion or imply Microsoft sponsorship." Frame the desk as an **honest "inspired by" reimplementation**, not official Freehand, not affiliated with or endorsed by Microsoft. Do not use Microsoft or Freehand logos in a way that looks official. The app name "Freehand Meter Lab" is a demo title and must sit next to that disclaimer.
- This demo is a **TypeScript reimplementation**. Do **not** depend on `freehand-ai` from PyPI and do not vendor the Python tree unless a later change explicitly needs a file for credit (the MIT notice is enough).
- `THIRD_PARTY_NOTICES.md` is about lobe-icons / models.dev artwork. We are not copying those assets.

## Verified facts

### Harness design (upstream, as implemented)

Freehand's rule, from the README and the paper: **give the model a shell, its own memory, and a meter, and let it decide everything else.**

- **One bash tool.** `tool_specs` / `_tool_specs` in `agent.py` register a single function named `bash`. It runs `bash -lc` in `config.json`'s `workdir`, returns combined stdout+stderr and the exit code, and kills the **process group** after `timeout_s` seconds (default `bash_timeout_s` or **120**, allowed range **1–86400**). The model may start a detached job (`nohup CMD > LOG 2>&1 &`). The public tool also requires a `description` string: "a clear, concise description of what this command does, in active voice and in the person's language… Do not echo the command's text, flags or file paths: the person often reads this description without seeing the command." That description is for the human UI; stream it on this desk.
- **A runtime prompt of about 200 words.** `src/freehand/prompt.md` is **202 words** / 1152 characters. It describes the loop, the one `bash` tool, the editable transcript path, the post-turn meter line, and how to stop (reply without a tool call). It is descriptive: no workflows, behavioral rules, or runtime reminders. Placeholders: `{transcript_path}` and `{image_part}`.
- **Self-editable history.** A run writes `transcript.json` (`{"items": [...]}` in the provider's native item format) after every turn. The model edits that file (typically through bash) to "remove, shorten or reorganize anything." See the mechanism below.
- **Token / cost / time meter.** After each turn, if `status_line` is on (default), the harness appends one developer/system note of the form:

  `[harness] turn {n} | context {tokens}[/window] tokens | total in {in} (cached {cached}) out {out}[ | ${cost}] | {minutes} min elapsed`

  README: "After every turn it also sees its own meter: context size, tokens (with the cached share), cost and elapsed time." Cost is omitted when `cost_known` is false. `src/freehand/meter.py` is the **terminal animation** ("slam") when context shrinks, not this numeric line. The desk should show the numeric meter; a shrink animation is optional, not required.

- **Optional automatic compaction** exists in `compaction.py`, is **off by default**, and is adapted from [pi](https://github.com/badlogic/pi-mono). Leave it **off** in this demo so the visible shrink comes from a model (or recorded) transcript edit, not a hidden threshold.

- **Upstream has no sandbox.** README (alpha warning) and `docs/security.md`: "the model's commands run with the permissions of the person who started it, and nothing asks before one runs." That is **not** what this demo does. We add a confined sandbox and say so, honestly, as a difference from official Freehand.

### How the model prunes or edits its history (actual mechanism)

From `Agent.load_transcript_if_edited` and the module docstring in `agent.py` (tree `608160a`):

1. The harness writes `transcript.json` and remembers its SHA and item count (`saved_len`).
2. The model can rewrite that file with bash (or a person can). Mid-turn, after each bash call, and again before the next model call, the harness re-reads the file.
3. If the SHA is unchanged, nothing happens. If the file is missing, nothing happens.
4. If the SHA changed, it parses `{"items": [ {...}, ... ]}` (or a top-level list). Every item must be a JSON object. On parse failure, the **previous in-memory transcript is kept** and the model is told via a harness note: `transcript.json was edited but could not be loaded ({error}); the previous transcript is used.`
5. On success, in-memory `items` become **the edited list plus any tail** appended since the file was last written (this turn's model output and tool results, if the edit happened mid-turn). A harness note is appended: `[harness] loaded your edited transcript.json ({before} -> {after} items[; the N items of the current turn were appended after them]).` Counters and a token estimate of the shrink are journaled.
6. An edited transcript is marked pending until the API accepts it. If the API rejects it, it is **reverted**, with the error shown (module docstring). A "last good" copy is stored only after a successful accepted write.
7. Call traces of removed context are kept **outside** the session tree the model searches, so pruning is real, not cosmetic.

That is the whole mechanism: **the conversation is a file the model can edit; the harness adopts a valid edit and tells the model it did.** There is no fixed-threshold compaction on the default path.

### Paper claims — exact sources and wording

Paper (arXiv:2612.02442 abstract, also on the project page), wording:

> It outscores the first-party harness of every model (Codex, Claude Code, and Gemini CLI) in all 11 settings, by 5.1 points on average at 49% lower cost, and runs fastest on average: in a controlled side-by-side rerun, each of the other harnesses takes 17–62% longer. It also outperforms OpenCode, Pi, DeepSeek Harness, and a bash-only harness that still fixes its workflow and timeouts, while with lower-tier models the first-party harnesses win again.

README "Results" (same 11 settings, slightly expanded wording):

> Across 11 settings (five benchmarks with GPT-6-astra, Claude Opus 5.5 and Gemini 4 Carbon), Freehand had the highest score and the lowest cost in every one, and the shortest mean time per task. Against the first-party harnesses it scored 5.1 points higher at 49% lower cost, and it also beat OpenCode, Pi, DeepSeek Harness and the bash-only mini-swe-agent. In a controlled side-by-side rerun on the same machines and API endpoints, each of the other harnesses took 17–62% longer.

The eleven first-party comparisons in that README table are: Terminal-Bench 4 × (GPT-6-astra, Claude Opus 5.5, Gemini 4 Carbon); Terminal-Bench Science × (GPT-6-astra, Claude Opus 5.5); Agents' Last Exam × (GPT-6-astra, Claude Opus 5.5); OSWorld 2.1 × (GPT-6-astra, Claude Opus 5.5); AutomationBench × (GPT-6-astra, Claude Opus 5.5). Gemini 4 Carbon appears only on Terminal-Bench 4.

**Weaker / lower-tier models.** README:

> With lower-tier models the order reverses. On Terminal-Bench 4 the first-party harness scores higher with GPT-6 Sol (Codex 34.9% vs. 29.2%), Claude Sonnet 5.5 (Claude Code 41.6% vs. 34.9%) and DeepSeek V4.1 Flash (DeepSeek Harness 28.9% vs. 23.8%). Freehand is built for frontier models; with a smaller model, that model's first-party harness may serve you better.

Paper body (Terminal-Bench 4, 5 rounds; Figure 5 / Table 7):

> Across all three lower-tier models from distinct families, first-party harnesses clearly help: Codex leads Freehand by 5.7 pp on GPT-6 Sol (34.9% vs. 29.2%), Claude Code leads by 6.7 pp on Claude Sonnet 5.5 (41.6% vs. 34.9%), and DeepSeek Harness leads by 5.1 pp on DeepSeek V4.1 Flash (28.9% vs. 23.8%). On frontier models, the outcome flips completely: within the same GPT-6 and Claude families, Freehand leads by 2.5 pp on GPT-6-astra (57.1% vs. 54.6%) and 7.0 pp on Claude Opus 5.5 (61.9% vs. 54.9%), while also leading Gemini CLI by 7.6 pp on Gemini 4 Carbon (57.1% vs. 49.5%)…

The project page summarizes the same flip as "leading Freehand by 5.1 to 6.7 points" on the lower-tier trio and "Freehand leads by 2.5 to 7.6" on the frontier trio. Prefer the paper's per-model figures when a number is shown. **These are the authors' benchmark results, not this demo's.**

### PyPI `freehand-ai` (not a dependency of this demo)

| Version | Uploaded (UTC) | IST |
| --- | --- | --- |
| 0.1.0 | 2026-12-02T21:16:47.309236Z | 3 Dec 2026, 2:46:47 AM IST |
| 0.1.1 | 2026-12-03T05:00:30.744857Z | 3 Dec 2026, 10:30:30 AM IST |
| 0.1.2 | 2026-12-04T12:23:54.785309Z | 4 Dec 2026, 5:53:54 PM IST |
| **0.1.3** (latest) | **2026-12-06T12:14:24.302190Z** | **6 Dec 2026, 5:44:24 PM IST** |

License MIT, `requires_python >=3.10`, author Microsoft Corporation. GitHub release `v0.1.3` is a preview. We reimplement the loop in TypeScript; we do not install this package.

## Open questions (do not invent; isolate behind the adapter)

- Whether `ai@7.1.0` usage objects expose a Gateway-provided cost, or only token counts we must price ourselves. Show tokens and elapsed time always. Show cost only from a real usage field or a **labelled** estimate with a documented price source; otherwise show cost as unknown (upstream does this with `cost_known`).
- Live tool-calling quality of the default Gateway model on this fixture. Recorded mode must not depend on a live call. If a live run fails, surface the error; do not fake a success.
- Image parts in the transcript (`{image_part}` in the official prompt). Defer unless a fixture truly needs them.
- Detached jobs / `nohup` escaping the sandbox. **Do not allow them** in this demo. That is a deliberate safety difference; say so.

## Age-compliant pins (bunfig minimumReleaseAge = 259200)

This is a TS reimplementation: **do not add `freehand-ai` or any Python package to the Bun app.** Never weaken `bunfig.toml`.

**Feature pins: `ai@7.1.0` and `@ai-sdk/gateway@4.0.162`.** `ai@7.1.0` already depends on `@ai-sdk/gateway@4.0.162` **exactly**, plus `@ai-sdk/provider@4.0.40` and `@ai-sdk/provider-utils@5.0.88`. Pin `ai` (and optionally pin those transitives) so bun cannot float to a younger release. Peer: `zod@4.6.7` (already used in-tree, `^3.25.76 || ^4.1.8`). Engines: `node >= 22` (Bun in this repo is fine). License: Apache-2.0.

| Package | Pin | Published (UTC) | IST | Gate |
| --- | --- | --- | --- | --- |
| **`ai@7.1.0`** | **7.1.0** | **2026-12-03T20:38:18.299Z** | **4 Dec 2026, 2:08:18 AM** | **newest that qualifies** (cleared 7 Dec 2026, 2:08:18 AM IST) |
| `ai@7.1.1` (latest) | — | 2026-12-04T22:06:38.110Z | 5 Dec 2026, 3:36:38 AM | **too new** until **8 Dec 2026, 3:36:38 AM IST** |
| **`@ai-sdk/gateway@4.0.162`** | **4.0.162** | **2026-12-03T19:39:38.184Z** | **4 Dec 2026, 1:09:38 AM** | matches `ai@7.1.0`; cleared 7 Dec 2026, 1:09:38 AM IST |
| `@ai-sdk/gateway@4.0.163` (latest) | — | 2026-12-04T22:06:10.863Z | 5 Dec 2026, 3:36:10 AM | **too new** until **8 Dec 2026, 3:36:10 AM IST** |
| `@ai-sdk/provider@4.0.40` | transitive | 2026-12-01T17:08:46.493Z | 1 Dec 2026, 10:38:46 PM | clears |
| `@ai-sdk/provider-utils@5.0.88` | transitive | 2026-12-03T19:37:23.696Z | 4 Dec 2026, 1:07:23 AM | clears |
| `@vercel/oidc@3.2.0` | transitive of gateway | 2026-02-11T02:00:17.267Z | 11 Feb 2026, 7:30:17 AM | clears |

Do **not** bump to `ai@7.1.1` / `@ai-sdk/gateway@4.0.163` until those publish times have cleared 259200 seconds. `@ai-sdk/react@4.0.195` also clears and depends on `ai@7.1.0`, but the desk can stream over our own Bun HTTP API; **do not add `@ai-sdk/react` unless a real UI hook needs it.**

Live path, from Vercel docs (checked 2026-12-07): `import { streamText } from 'ai'` with a string model id (the SDK routes through AI Gateway and reads **`AI_GATEWAY_API_KEY`**). Documented example model: **`openai/gpt-6-astra`**. Default to that; allow `AI_GATEWAY_MODEL` to override. Keys stay on the server. This local desk must **not** depend on Vercel OIDC. Default stays **recorded** even when a key is present, so a paid call is opt-in (same pattern as Ergo Fix Loop): e.g. an explicit Live control, not "key set ⇒ immediately bill."

Reuse the shared Vite/shadcn set already in tree (all already clear the gate): `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `@vitejs/plugin-react@5.2.0`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `@tailwindcss/vite@4.3.4`, `@types/bun@1.4.4`, `@types/node@24.19.2`, `@types/react@19.1.13`, `@types/react-dom@19.1.9`, `zod@4.6.7`, `sonner@2.0.8`, `lucide-react@1.69.0` (do **not** bump to `1.85.0` or later until those publish dates clear), `@base-ui/react@1.9.0`, `@fontsource-variable/geist@5.3.0`, `shadcn@4.23.0`, `class-variance-authority@0.7.1`, `cn@0.5.2`, `next-themes@0.4.6`, `tw-animate-css@1.4.0`, and the same ESLint set as Ergo / Oracle Bug Hunt. Do not add Playwright unless a gate-clear version is already in tree.

## Single-user MVP

In:

- A **Freehand-style loop** in TypeScript: one `bash` tool (`command`, `timeout_s`, required plain-English `description`), an adapted ~200-word descriptive prompt (with MIT credit), a `transcript.json` the model can edit, a post-turn status line, and adoption of valid transcript edits (including mid-turn, with tail-append and parse-error fallback).
- A **fixture task** in a throwaway sandbox: a small TypeScript module plus failing tests; the agent is asked to make the tests pass. The bugs are authored fixtures, not a live mystery.
- **Sandbox safety** (deliberate difference from official Freehand): unique temp dir as the only cwd; allowlisted environment (**no** inherited API keys); clamp `timeout_s` to a modest hard cap (recommend ≤ 30s, never the upstream 86400); `start_new_session` / process-group **SIGKILL** on timeout or cancel; cancel stdout/stderr reads so the parent cannot hang (lesson from PR #20); **never run a command outside the sandbox**. Block or no-op detached/`nohup` patterns that would outlive the kill. Isolation is best-effort; say that.
- **Desk:** stream each bash `description` (and optionally the command in a secondary line). A **history panel** whose item count / token estimate **visibly shrinks** when a transcript edit is adopted. A **live meter** for context tokens, cumulative in/out (cached share if known), cost, and elapsed time. Recorded figures must be labelled **recorded**.
- A **Heavy preset** toggle: rerun the **same fixture task** under a contrast harness that *does* decide for the model (a longer workflow-style prompt we write ourselves — **do not copy** Codex / Claude Code / Gemini CLI prompts — a **fixed** command timeout, and a history that only grows). Show the two meters side by side. This contrast is **ours**, not a reproduction of the paper's 11 settings.
- **Recorded demo mode** from fixtures, with **no key**. The recorded Freehand-style trace **must include a prune** so the history panel shrinks in the video. `DEMO=1` may auto-play: recorded Freehand-style run, then the heavy-preset rerun.
- **Live mode** (opt-in): `AI_GATEWAY_API_KEY` + `ai@7.1.0` `streamText` (or `generateText` if streaming tools is awkward — prefer streaming) + default model `openai/gpt-6-astra` (override `AI_GATEWAY_MODEL`). Same sandbox and tools.
- **Mode banner:** `cd apps/freehand-meter-lab && bun install && bun run dev`; "inspired by Microsoft Freehand (MIT), not official / not affiliated"; TypeScript reimplementation; recorded vs live; "official Freehand has no sandbox; this desk confines bash to a temp dir"; paper results are the authors', not this desk's; pin `ai@7.1.0`.
- `NOTICE` (or `CREDITS`) with the Microsoft MIT copyright + permission notice; README cites arXiv:2612.02442.
- One root README Demos row; at least one screenshot and one mp4 (h264 / yuv420p) of the running desk: recorded Freehand-style run (descriptions, a prune that shrinks history, meter), then the heavy-preset comparison.

Out: installing `freehand-ai`, weakening `bunfig`, unsandboxed bash, claiming the paper's +5.1 / 49% / 11-settings numbers as this demo's measurements, copying a first-party commercial system prompt, Microsoft logos that imply sponsorship, image-in-transcript support as a required path, MCP, a general desktop agent, Playwright e2e unless a gate-clear version is already in tree, deployment, defaulting `reasoning` / effort to anything undocumented.

## Architecture

```
Vite + React + shadcn desk
  Banner (inspired-by, recorded vs live, sandbox disclaimer)
  Task pane (fixture source + failing tests)
  Command stream (plain-English descriptions)
  History panel (items; shrinks on adopted transcript edits)
  Meter (tokens / cost / time) — label recorded figures
  Run + Heavy-preset toggle (side-by-side meters)
    ──▶ POST /api/run    { harness: "freehand" | "heavy", mode?: "recorded" | "live" }
       ◀── SSE or chunked events: description, command, transcript_edit, meter, done

server/
  env.ts          AI_GATEWAY_API_KEY, AI_GATEWAY_MODEL, DEMO, recorded default
  loop.ts         Freehand-style turn loop + heavy-preset contrast
  transcript.ts   write / adopt transcript.json (SHA, tail, parse errors)
  sandbox.ts      temp dir, allowlisted env, timeout, kill process group, cancel reads
  prompt.ts       adapted ~200-word prompt + NOTICE credit
  gateway.ts      streamText / generateText via ai@7.1.0 (server-only)
  recorded.ts     fixture traces (must include a prune)

fixtures/
  task/           small TS module + failing tests (seeded into each sandbox)
  traces/         recorded freehand + heavy runs

NOTICE            Microsoft MIT copyright + permission notice
```

The browser never sees the API key and never executes bash. Recorded mode must work with every key unset.

## Stack (one line each)

- **Bun**: repo standard; `bun install && bun run dev`.
- **Vite + React + TS** (`bunx create-vite`, skip install, write `bunfig.toml` before `bun install`): one-screen desk, fast capture.
- **shadcn/ui minimalist + Tailwind**: Card, Badge, Button, ScrollArea, Tooltip, Sonner on demand.
- **`ai@7.1.0`** (server-only): official Vercel AI SDK; string model ids route through AI Gateway with `AI_GATEWAY_API_KEY`.
- **`@ai-sdk/gateway@4.0.162`**: exact companion of `ai@7.1.0`; pin so it cannot float to `4.0.163`.
- **`zod@4.6.7`**: peer of the SDK; request/event validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` **before** any install, pin `ai@7.1.0`, `@ai-sdk/gateway@4.0.162`, `zod@4.6.7`, and the shared desk set. Prove `bun install` leaves a clean lockfile and `bun run build` works. If any folder you ship is named `dist` (vendored or third-party), un-ignore it in the **app** `.gitignore` so git does not drop it (lesson from PR #21). The app's own Vite `dist/` stays ignored.
2. Implement `transcript.ts` (write `{"items":[...]}`, SHA adopt, mid-turn tail, parse-error fallback, harness notes) and `sandbox.ts` (temp dir, allowlisted env with keys stripped, clamped timeout, process-group SIGKILL, cancelled stream reads, refuse work outside the sandbox). Tests: keys are not visible to the child; a hanging child is killed before the test timeout; a command cannot write outside the temp dir; a valid prune shrinks items; a malformed transcript.json is rejected and the previous items remain.
3. Author the fixture task and **recorded traces** for both harnesses. The Freehand-style recorded trace must include a transcript prune and a test-fix ending. Wire recorded playback so the desk works with no key. Implement the adapted prompt + `NOTICE`. Implement a clearly labelled heavy-preset contrast (our prompt, fixed timeout, no self-edit).
4. Optional live adapter: `streamText` / tools via `ai@7.1.0`, default model `openai/gpt-6-astra`, key server-side, opt-in Live control. Meter from real usage; cost only if known or labelled. Fail visibly if the Gateway rejects the request.
5. Build the desk: banner, command descriptions, shrinking history, live meter, side-by-side heavy-preset comparison, recorded labels. `DEMO=1` may auto-play the recorded walkthrough. Validate `bun test` (twice in spirit: write tests that are deterministic) and `bun run build`. Capture a screenshot and an mp4 (h264 / yuv420p). Append one root README Demos row.

## Build constraints (cloud agent)

- Touch **only** `apps/freehand-meter-lab/` plus **one** new row in the root README Demos table. Do not edit other apps, skills, or tracker files. Never create a new repo.
- Open **exactly one PR** against `https://github.com/AseemWangoo/x-bookmark-demos` (this repo). The PR body must include at least **one screenshot AND one video** (mp4 h264/yuv420p) of the running app exercising the flow above.
- `bun install`, `bun test`, and `bun run build` must pass cleanly. Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not bump `ai` past `7.1.0` or `@ai-sdk/gateway` past `4.0.162` until those newer publish times have cleared the 3-day gate. Do not bump `lucide-react` to `1.85.0` or later until those publish dates clear the gate.
- If the app has vendored or third-party `dist` folders, make sure `.gitignore` does not drop them (the lesson from PR #21).
- Honest labelling: inspired-by TypeScript reimplementation with MIT credit; not official Freehand; official Freehand has no sandbox, this desk does; recorded numbers are recorded; do not claim the paper's results for this demo.

## Deferred

`ai@7.1.1` / `@ai-sdk/gateway@4.0.163` until they clear the age gate (8 Dec 2026, 3:36 AM IST), installing `freehand-ai`, image-in-transcript, detached jobs, optional upstream compaction, MCP, a faithful clone of a commercial heavy harness prompt, unsandboxed execution, Playwright e2e unless a gate-clear version is already in tree, deployment, presenting this desk's meters as the paper's +5.1 / 49% / 11-setting results.

## Post notes

Honest framing: an **inspired-by TypeScript reimplementation** of Microsoft Freehand (one bash tool, a short descriptive prompt, a self-editable transcript, a token/cost/time meter) on a **fixture** "make the tests pass" task, with a **recorded** walkthrough and a heavy-preset meter comparison. Credit the MIT license and cite arXiv:2612.02442. Do not claim the paper's benchmark numbers. Do not imply Microsoft sponsorship. Official Freehand is unsandboxed; say that this desk is not. Reconfirm X handles at post time (tracker source is the 2026-12-07 scout bookmark). Tag at most three verified handles.
