# Ergo Fix Loop: PLAN

Sources (read 2026-12-02, ~05:00 UTC / 10:30 AM IST):

- Official announcement: [Introducing Amazon Ergo](https://www.aboutamazon.com/amazon-ergo) (Amazon Frontier Model Research, published 1 Dec 2026) — architecture, Bedrock speed, Turbo / Trainium3SR, pricing, license name
- Official product page: [aws.amazon.com/products/ergo](https://aws.amazon.com/products/ergo/)
- Official Bedrock model card: [Amazon Ergo-1.0](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html) — model IDs, CRIS pricing, context / output limits, `reasoning_effort` sample
- Official license: [Amazon Ergo Open-Weights License](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0-license.html) (effective 1 Dec 2026). Same text on Hugging Face at [Amazon-FMR/Ergo LICENSE.md](https://huggingface.co/Amazon-FMR/Ergo/raw/main/LICENSE.md)
- Open weights: [huggingface.co/Amazon-FMR/Ergo](https://huggingface.co/Amazon-FMR/Ergo)
- OpenRouter model page: [openrouter.ai/amazon/ergo-1.0](https://openrouter.ai/amazon/ergo-1.0) and live JSON [GET /api/v1/models](https://openrouter.ai/api/v1/models) / [GET .../amazon/ergo-1.0/endpoints](https://openrouter.ai/api/v1/models/amazon/ergo-1.0/endpoints)
- OpenRouter reasoning docs: [Reasoning Tokens](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)
- OpenRouter model llms.txt: [openrouter.ai/amazon/ergo-1.0/llms.txt](https://openrouter.ai/amazon/ergo-1.0/llms.txt)
- Jeff Bezos thread (1 of 4): [x.com/JeffBezos/status/2127828099622695164](https://x.com/JeffBezos/status/2127828099622695164) (2026-12-01T18:12:06Z / 2 Dec 2026, 12:42 AM IST). Speed claim is in (2 of 4): [2127828101250134067](https://x.com/JeffBezos/status/2127828101250134067)
- npm registry `time` for `openai`, `@openrouter/sdk`, and the shared Vite/shadcn set (age gate = 3 days = 259200s; checked 2026-12-02T05:00:34Z / 10:30 AM IST)

## Goal

A one-screen **fix loop**. The user pastes a small buggy TypeScript function and its failing tests. **Amazon Ergo** proposes a patch, the app runs the tests in a **local sandbox**, and the loop repeats until the tests pass (or a step cap is hit). A live panel shows each step, the diff, tokens/sec, and cost per run. The live path is **OpenRouter** with `OPENROUTER_API_KEY` and model `amazon/ergo-1.0`. Direct Bedrock is optional. A **recorded demo mode** (fixtures, no key) is required for the screenshot and video.

Label recorded captures honestly. Do not present official Bedrock or Turbo speed claims as numbers this desk measured. Keep the sandbox limited and document what it actually isolates.

## Verified API facts

### Model, size, and context

Official announcement, product page, and Bedrock model card all agree:

- Amazon Ergo (Bedrock name **Ergo-1.0**) is a mixture-of-experts transformer with **1.1 trillion total parameters** and **55 billion active per token**.
- Context window: **1M tokens** (OpenRouter lists **1,048,576**; the Bedrock Global/US endpoints report **1,048,568** — use 1M in UI copy and do not invent a third number).
- Max output: **128K tokens (131,072)**.
- Launch: **1 December 2026**. Knowledge cutoff on the Bedrock card: **May 2026**.
- Text in, text out. Built for software engineering and agentic workflows.
- Open weights on Hugging Face: **`Amazon-FMR/Ergo`**. This demo **must not** download the weights.

### License (not MIT / not Apache)

Weights are under the **Amazon Ergo Open-Weights License** (effective 1 Dec 2026), not a standard OSI license. Official terms allow running, fine-tuning, modifying, redistributing, and commercial use, subject to:

1. Include the license with copies or substantial portions of the Model.
2. Follow applicable law and the Acceptable Use Policy (Exhibit A).
3. A **Model as a Service** clause: if the licensee (and affiliates) exceed **US$20,000,000** aggregate gross revenue in any consecutive 12 months and offer the model or a customized version as a third-party inference or fine-tuning API / hosted endpoint, they must get a separate written agreement with Amazon first. That clause does **not** apply to internal/research use or to using the model as a component of one's own product that is not a MaaS business.
4. No using Ergo to reverse engineer or reconstruct its training data.
5–6. AS IS, no warranty, limited liability.

This desk **calls a hosted API**; it does not redistribute weights. Still say "open-weight under the Amazon Ergo Open-Weights License," never "open source" or "MIT."

### Bedrock IDs and pricing (optional path)

From the [Bedrock model card](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html):

- Base model ID: **`amazon.ergo-1.0`**
- US Geo CRIS profile: **`us.amazon.ergo-1.0`** (US Regions only)
- Global CRIS profile: **`global.amazon.ergo-1.0`**
- **In-Region inference is not supported.** Official samples use `global.amazon.ergo-1.0` (or `us.amazon.ergo-1.0`) against `bedrock-runtime` / the OpenAI-compatible Bedrock base URL.

On-demand prices per 1M tokens:

| Inference option | Input | Output | Cache read | Cache write (TTL 30 min) |
| --- | --- | --- | --- | --- |
| Global CRIS (Standard) | **$1.00** | **$3.00** | $0.03 | $1.25 |
| US CRIS (Standard) | **$1.10** | **$3.30** | $0.033 | $1.375 |

Standard, Flex, and Batch are listed at the same rate on that card. Bedrock also states Zero Data Retention and Zero Operator Access; that applies to **Bedrock**, not automatically to OpenRouter or third-party providers.

Bedrock chat-completions sample (same card):

- `reasoning_effort="medium"` with allowed values **`low | medium | high | xhigh | max`**. The comment says **`"none" returns 400`**.
- `max_completion_tokens=8192` — "reasoning uses part of this; keep >= 8192."
- Client: `openai` with `base_url="https://bedrock-runtime.<region>.amazonaws.com/openai/v1"` and `api_key=os.environ["AWS_BEARER_TOKEN_BEDROCK"]`.

### OpenRouter slug, pricing, and providers (required live path)

- Official slug: **`amazon/ergo-1.0`** (canonical `amazon/ergo-1.0-20261201`).
- `POST https://openrouter.ai/api/v1/chat/completions` with `Authorization: Bearer $OPENROUTER_API_KEY`.
- Listed prices (model page + endpoints JSON, per 1M tokens):

  | Provider tag | Input | Output | Cache read |
  | --- | --- | --- | --- |
  | Amazon Bedrock `amazon-bedrock/global` | $1.00 | $3.00 | $0.03 |
  | Amazon Bedrock `amazon-bedrock/us` | $1.10 | $3.30 | $0.033 |
  | Morph `morph/fp4` | $1.00 | $3.00 | $0.03 |

- Context on the OpenRouter model object: 1,048,576; `max_completion_tokens`: 131,072. Endpoints advertise `tools`, `tool_choice`, `response_format` / `structured_outputs`, `reasoning`, `include_reasoning`, and `max_tokens`.
- OpenRouter's public latency table at plan time showed roughly **~140 tok/s P50** on the Bedrock provider and **lower** on Morph — far below Amazon's official 400+ / 2,200 figures. Treat OpenRouter's table as a snapshot, not a promise, and **never** put those official figures on the live panel unless this app measured them.

### Speed claims (quote, do not treat as this demo's measurement)

- **Standard Bedrock:** announcement and product page: Ergo generates **over 400** (product page: **400**) output tokens per second on Amazon Bedrock, served on **AWS Trainium3**.
- **Turbo (limited preview):** announcement: on **Trainium3SR** (Trainium3 plus a specialized SRAM-based decoding chip) Ergo reaches **2,200** output tokens per second; "Turbo mode is available in limited preview, and its pricing will be announced later." Product page: "In Turbo mode, available in limited preview, Ergo generates 2,200 output tokens per second."
- **Bezos (2 of 4)** (2026-12-01T18:12:07Z): "Running on Trainium3 alongside the new Trainium3SR SRAM-based decoding chip, Ergo delivers 2,200 output tokens per second." That is the Turbo configuration, **not** Trainium3 alone. Do not shorten this to "2,200 tok/s on Trainium3."

### Reasoning-token controls on OpenRouter

OpenRouter's [reasoning docs](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens):

- Use a `reasoning` object. Set **either** `effort` **or** `max_tokens`, not both. `enabled` is inferred. Chat Completions may also send `reasoning.exclude` to omit reasoning text from the response.
- Documented `effort` strings in that general guide: `"max"`, `"xhigh"`, `"high"`, `"medium"`, `"low"`, `"minimal"`, `"none"`.
- Reasoning tokens are **output tokens and billed as such**, and on most providers they count against `max_tokens` / `max_completion_tokens`.

For Ergo specifically, `GET /api/v1/models` at plan time returned:

```json
"reasoning": { "mandatory": true, "default_enabled": true }
```

That object **did not** include `supported_efforts`. Do not invent a supported-effort list from OpenRouter. Use the **Bedrock sample** values (`low | medium | high | xhigh | max`) on the OpenRouter `reasoning.effort` field. **Do not send `none`** (Bedrock documents a 400). **Do not default the demo to `xhigh` or `max`.** Default **`medium`**, matching the official Bedrock sample, and keep `max_tokens` / `max_completion_tokens` at least **8192**. Whether OpenRouter `reasoning.max_tokens` is honored for Ergo is **unverified** — do not use it unless a live call is quoted.

### SDK pin (3-day gate)

OpenRouter is OpenAI-compatible. The official Bedrock sample also uses the `openai` client. **Pin `openai@7.65.0`** (Apache-2.0, `engines.node: >=22`). One client covers both paths: OpenRouter `baseURL: "https://openrouter.ai/api/v1"` + `OPENROUTER_API_KEY`, and optional Bedrock `baseURL: "https://bedrock-runtime.<region>.amazonaws.com/openai/v1"` + `AWS_BEARER_TOKEN_BEDROCK`.

npm `time` at 2026-12-02T05:00:34Z:

| Package | Version | Published (UTC) | IST | 72h gate |
| --- | --- | --- | --- | --- |
| **`openai@7.65.0`** | **7.65.0** | **2026-11-26T07:24:26.357Z** | **26 Nov 2026, 12:54 PM** | **newest that qualifies** (~142h) |
| `openai` 7.66.0 | 7.66.0 | 2026-11-30T21:31:16.945Z | 1 Dec 2026, 3:01 AM | too new |
| `openai` 7.67.0 / 7.68.0 (latest) | | 1–2 Dec 2026 | | too new |
| `@openrouter/sdk@1.5.145` | 1.5.145 | 2026-11-29T04:21:13.162Z | 29 Nov 2026, 9:51 AM | newest that qualifies; **do not add it** — prefer the single `openai` client |
| `@openrouter/sdk` 1.5.146–1.5.160 (latest) | | 30 Nov–2 Dec 2026 | | too new |

If `openai@7.65.0` typings omit OpenRouter's `reasoning` field, pass it through the request (`extra_body` or equivalent) rather than bumping the package past the gate. Do not use `@openrouter/sdk` unless `openai@7.65.0` cannot do the job; if you switch, pin **`1.5.145`**, not latest. Plain `fetch` to OpenRouter is an allowed fallback with **no extra HTTP SDK**.

## Open questions (do not invent; isolate behind the adapter)

- Exact OpenRouter `supported_efforts` for `amazon/ergo-1.0` (not present on the model object at plan time). Stick to Bedrock's `low|medium|high|xhigh|max`.
- Whether `reasoning.max_tokens` works for Ergo on OpenRouter.
- Whether a given OpenRouter provider (especially Morph `fp4`) returns reasoning text the same way Bedrock does.
- Whether Turbo 2,200 tok/s is reachable through OpenRouter or this desk at all (officially a **limited preview**, pricing TBA).
- Live tokens/sec and cost on OpenRouter in the agent's environment — measure if a key is present, otherwise keep recorded fixtures and label them.
- `openai@7.65.0` typing gaps for OpenRouter-only fields.

## Age-compliant pins (bunfig minimumReleaseAge = 259200)

**Feature pin: `openai@7.65.0`.** Do not bump to 7.66.0+ until that publish time is at least 259200 seconds old. Do not add `@openrouter/sdk`, AWS SDK, or Bedrock-only packages unless the optional Bedrock path needs them; if it does, they must also clear the gate.

Reuse the shared Vite/shadcn set already in tree: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `@vitejs/plugin-react@5.2.0`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `@tailwindcss/vite@4.3.4`, `@types/bun@1.4.4` (1.4.5 also clears the gate), `@types/node@24.19.2`, `@types/react@19.1.13`, `@types/react-dom@19.1.9`, `zod@4.6.7`, `sonner@2.0.8`, `lucide-react@1.69.0` (`1.83.0`, published 2026-11-28T06:13:25Z, is the newest lucide that also clears the gate; **`1.84.0`** from 2026-11-29T06:11:17Z and later do **not** — at plan time `1.84.0` was still short of 72h), `@base-ui/react@1.9.0`, `@fontsource-variable/geist@5.3.0`, `shadcn@4.23.0`, `class-variance-authority@0.7.1`, `cn@0.5.2`, `next-themes@0.4.6`, `tw-animate-css@1.4.0`, `eslint@9.36.0`, `@eslint/js@9.36.0`, `eslint-plugin-react-hooks@5.2.0`, `eslint-plugin-react-refresh@0.4.20`, `globals@16.4.0`, `typescript-eslint@8.44.0`.

Do not add Playwright unless its resolved version already clears the gate — `bun test` unit/API tests are the required suite. Do not add a diff library unless an in-tree or age-clear pin is used; a small line-diff is fine.

## Single-user MVP

In:

- **Editor**: two panes (buggy TypeScript function + failing `bun:test` tests) and a **Load fixture** button. The fixture is a short, hand-authored bug (for example an off-by-one or wrong comparison) with tests that fail first and pass after the recorded patches. Label it as a fixture, not a live Ergo transcript, in recorded mode.
- **Fix loop**: send source + tests + last test output to Ergo; parse a proposed patch (unified diff or a full-file replacement — pick one and test it); apply it in the sandbox; run tests; repeat until pass or a cap (default **5** steps).
- **Sandbox (required, document honestly):** run tests in a **Bun subprocess** with a hard timeout (for example 8s), **cwd = a unique temp dir** that contains only the current source and tests, **no inherited secrets** (do not pass `OPENROUTER_API_KEY` / AWS tokens into the child), and **no intended network**. This is **best-effort isolation**, not a VM, seccomp jail, or a guarantee against hostile code. The README must say that. Do not `eval` model output in the server process. Only run `bun test` (or an equivalent allowlisted `bun` invocation) against the temp files.
- **Live panel**: step index, status (proposed / tests failed / tests passed), unified diff, **tokens/sec**, and **cost for that run**. Tokens/sec = output tokens (including reasoning tokens if usage reports them) divided by the streamed generation wall time, and only from a **real** live response. Recorded mode may show fixture numbers but must label them **recorded** (not "measured on OpenRouter/Bedrock"). Cost uses official OpenRouter / Bedrock rates from usage (`$1 / $3` for Morph and Bedrock Global; `$1.10 / $3.30` if the US Bedrock route is identified). Reasoning tokens are billed as output. If the provider is unknown, show the $1/$3 figure and say which rate was assumed.
- **Recorded demo mode** (default when `OPENROUTER_API_KEY` is missing, and always available as a toggle): replay a fixture trace (two or three steps, last step green). **No network call to OpenRouter or Bedrock.** Banner says **recorded demo mode**. This is the path for the screenshot and mp4.
- **Live mode** (optional): `OPENROUTER_API_KEY` + `openai@7.65.0` + `amazon/ergo-1.0` + `reasoning: { effort: "medium" }` + `max_tokens` >= 8192, streamed. Default stays recorded even when a key is present, so a paid call is opt-in. Optional Bedrock via `AWS_BEARER_TOKEN_BEDROCK` and `global.amazon.ergo-1.0` can be a second live target; it is not required for the PR video.
- **Mode banner**: `bun install && bun run dev`, pin `openai@7.65.0`, model `amazon/ergo-1.0`, recorded vs live, "open-weight under the Amazon Ergo Open-Weights License," and a one-line sandbox disclaimer. Official 400+ / 2,200 tok/s figures, if mentioned, belong in the README as **Amazon's published Bedrock / Turbo numbers**, not on the measurement panel.
- **Run:** `cd apps/ergo-fix-loop && bun install && bun run dev`.
- The cloud agent appends **one row** to the root README Demos table and includes at least one screenshot **and** one video of the **recorded** walkthrough (load fixture, failing tests, proposed diff, next step, tests pass, panel shows labeled recorded tok/s and cost). Video must be mp4 **h264 / yuv420p**.

Out: downloading or serving the 1.1T weights, Turbo mode / Trainium3SR, claiming 400 or 2,200 tok/s as this app's measurement, a general-purpose coding agent, network access from the sandbox, unsandboxed `eval`, Playwright e2e unless a gate-clear version is already in tree, deployment, Bedrock as a required path, `@openrouter/sdk`, `reasoning.effort` of `xhigh` or `max` as the default.

## Architecture

```
Vite + React + shadcn desk
  SourcePane + TestPane + DiffPane + StepTrace
  Metrics (tok/s, cost) + ModeBanner
    ──▶ GET  /api/mode          recorded | live (never leaks keys)
    ──▶ POST /api/run           start or continue a loop
    ──▶ GET  /api/run/:id       status + steps (reload-safe enough for the desk)
       ◀── JSON RunView (SSE optional for live tokens)

server/
  openrouter.ts       OpenAI({ baseURL: OpenRouter, apiKey })
  bedrock.ts          optional OpenAI({ baseURL: Bedrock, apiKey: bearer })
  loop.ts             propose patch → apply → sandbox test → repeat
  sandbox.ts          temp dir, bun test, timeout, no inherited secrets
  recorded.ts         fixture source, tests, diffs, usage, timings
  env.ts              OPENROUTER_API_KEY, optional AWS_BEARER_TOKEN_BEDROCK,
                      REASONING_EFFORT=medium, DEMO=1

shared/
  fixtures/           hand-authored buggy TS + tests + recorded trace
  types.ts            RunView, Step, Metrics

Do not commit secrets. Do not log API keys.
```

Keep the `openai` client and keys on the server. The browser never sees the key. Recorded mode must work with every key unset.

## Stack (one line each)

- **Bun**: repo standard; `bun install && bun run dev`; also the sandbox runner.
- **Vite + React + TS** (`bunx create-vite`, skip install, write `bunfig.toml` before `bun install`): one-screen desk, fast capture.
- **shadcn/ui minimalist + Tailwind**: Card, Badge, Button, ScrollArea, Textarea, Tabs, Tooltip, Sonner on demand.
- **`openai@7.65.0`** (server-only): OpenAI-compatible Chat Completions to OpenRouter (required live path) and optionally Bedrock.
- **zod**: request, patch, and response validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` **before** any install, pin the dependency set (including `openai@7.65.0`), prove `bun install` and `bun run build`.
2. Implement the sandbox and a fixture: write source + tests to a temp dir, run `bun test` with a timeout and without inherited secrets, assert the buggy fixture fails and the patched fixture passes. Tests must also prove a timeout and that the child cannot see `OPENROUTER_API_KEY`. Document the isolation limits in the README.
3. Implement recorded `/api/mode` and `/api/run`: replay the fixture loop (fail → patch → fail or pass → final pass). Metrics in the payload are labeled recorded. Tests: no key required; `/api/mode` never returns a key; citation of official $1/$3 for fixture cost is explicit; tok/s are not claimed as live measurements.
4. Implement the live OpenRouter loop behind the same contract: `amazon/ergo-1.0`, `reasoning.effort = medium`, `max_tokens >= 8192`, stream, parse a patch, sandbox, cap steps. Measure tok/s only from real streamed usage / wall time. Compute cost from usage and the matching provider rate when known. If the key is missing, refuse live and fall back to recorded. Mock the OpenAI client in tests; do not require a real key in CI. Optional Bedrock adapter may be stubbed or implemented but is not needed for the video.
5. Build the desk: fixture loader, editors, step trace, diff, labeled metrics, recorded-vs-live banner, sandbox disclaimer. `DEMO=1` may auto-advance the recorded walkthrough for capture.
6. Validate `bun test` and `bun run build`; capture a screenshot and a video (mp4 h264/yuv420p) of the **recorded** walkthrough. Label the capture as recorded demo mode with fixture bugs.

## Build constraints (cloud agent)

- Touch **only** `apps/ergo-fix-loop/` plus **one** new row in the root README Demos table. Do not edit other apps, skills, or tracker files. Never create a new repo.
- Open **one PR** against `https://github.com/AseemWangoo/x-bookmark-demos` (this repo). The PR body must include at least **one screenshot AND one video** (mp4 h264/yuv420p) of the running app exercising the recorded flow (load fixture, failing tests, diff, loop, passing tests, recorded tok/s and cost). A scripted walkthrough is fine; the UI must still be honest that this is recorded demo mode.
- `bun install`, `bun test`, and `bun run build` must pass cleanly. Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not bump `openai` past `7.65.0` unless a newer version's publish time has already cleared the 3-day gate. Do not bump `lucide-react` to `1.84.0` or later until those publish dates clear the gate.
- Honest labelling: recorded demo mode / fixture bugs; tokens/sec on the panel are measured live or labeled recorded; official 400+ and 2,200 tok/s figures are Amazon's Bedrock / Turbo claims, not this desk; live path needs `OPENROUTER_API_KEY`; license is the Amazon Ergo Open-Weights License, not MIT.

## Deferred

`openai@7.66.0+` and `@openrouter/sdk` until they clear the age gate, required Bedrock auth, Turbo / Trainium3SR, downloading weights, a general agent / tool runtime, unsandboxed execution, Playwright e2e unless a gate-clear version is already in tree, deployment, official latency claims as if measured here, default `xhigh` / `max` reasoning.

## Post notes

Honest framing: a fix loop on **Amazon Ergo** (`amazon/ergo-1.0` via OpenRouter) that proposes a patch and re-runs tests in a local sandbox until they pass. The video shows **recorded demo mode** against a fixture bug. Do not claim the capture measured 400 or 2,200 tok/s. Do not call the model MIT / open source. Tag at most three verified handles: `@JeffBezos` (id 15506669, blue), `@awscloud` (id 66780587, business), `@OpenRouter` (id 1681349314797240320, business) — reconfirm at post time. Also verified and extra: `@amazon` (id 20793816, business), `@amazonnews` (id 818902172347678720, business), `@AmazonScience` (id 1204445607978569729, business). Do **not** tag unverified `@AmazonFMR` (id 2084883478848610304) or unverified `@AWS` (id 793528302140989440).

