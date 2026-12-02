# Ergo Fix Loop

Paste a small buggy TypeScript function and its failing `bun:test` file. Amazon Ergo proposes a unified diff, the desk applies it, and a local Bun subprocess re-runs the tests. The loop stops when the tests pass or after 5 steps.

The model is **open-weight under the Amazon Ergo Open-Weights License**. This desk calls a hosted API. It does not download or redistribute the 1.1T weights.

Source bookmark: [Amazon Ergo, @JeffBezos](https://x.com/JeffBezos/status/2127828099622695164). Architecture, pricing, and the license name are from Amazon's 1 Dec 2026 announcement, the Bedrock model card, and the OpenRouter model page. See [PLAN.md](./PLAN.md).

## Run

```bash
cd apps/ergo-fix-loop
bun install
bun run dev
```

Vite is on `http://127.0.0.1:5173` and proxies `/api` to the Bun server on port 8787.

No key is required. The desk **defaults to recorded demo mode** even when `OPENROUTER_API_KEY` is set, so a paid call is opt-in. Recorded mode replays a hand-authored fixture. It does not call OpenRouter or Bedrock. The screenshot and the walkthrough are recorded demo mode.

`bun test` and `bun run build` cover the sandbox, the diff applier, the $1/$3 cost quote, the mode payload (it never returns a key), the recorded loop, live-without-a-key fallback, and a mocked live client.

## Recorded fixture

`Load fixture` fills a hand-authored bug, not a live Ergo transcript. `countInRange` uses exclusive comparisons. The tests expect both endpoints.

1. Baseline fails (got 2, want 4).
2. Step 1 includes only the low endpoint. Tests still fail.
3. Step 2 includes only the high endpoint. Tests still fail.
4. Step 3 includes both endpoints. Tests pass.

Each step's tokens/sec, token counts, and wall time are **fixture numbers labeled recorded**. They are not a measurement from this desk, OpenRouter, or Bedrock. Cost for those steps uses the official **$1.00 input / $3.00 output per 1M tokens** rate and the panel says the provider was not identified. Reasoning tokens in the fixture are already inside the output count and are not added twice.

`DEMO=1` auto-plays that walkthrough after the API answers. Leave it unset for a manual desk.

## Sandbox

Tests run as `bun test solution.test.ts` in a new temp directory that contains only `solution.ts` and `solution.test.ts`. The child gets an allowlisted environment (`PATH`, `HOME`, locale, and the temp dir). It does not inherit `OPENROUTER_API_KEY`, AWS tokens, or proxy variables. At 8 seconds the process group, including grandchildren, is killed and the output reads are cancelled.

This is **best-effort isolation**. It is not a VM, a seccomp jail, or a network namespace. A hostile test can still open a socket. The server does not `eval` model output. The only command it runs is that `bun test` invocation.

## Live mode

Choose **Live OpenRouter** and set `OPENROUTER_API_KEY` on the server process. The browser never receives the key.

```bash
OPENROUTER_API_KEY=... bun run dev
```

The adapter is `openai@7.65.0`:

- `baseURL: "https://openrouter.ai/api/v1"`
- model `amazon/ergo-1.0`
- `reasoning: { effort: "medium" }` (or `low` / `high` when `REASONING_EFFORT` says so)
- `max_tokens: 8192`
- streamed chat completions

`none`, `minimal`, `xhigh`, and `max` are not sent. Unset or anything outside `low|medium|high` stays `medium`.

Tokens/sec on a live step is output tokens (reasoning included when `completion_tokens` already contains them) divided by generation wall time, from the request start through the end of the stream. If the provider string is missing, cost uses **$1 / $3** and the panel says that rate was assumed (Bedrock Global CRIS and Morph fp4). `amazon-bedrock/us` or `us.amazon.ergo` uses **$1.10 / $3.30**. Other known Global or Morph tags use **$1 / $3** without the assumption flag.

Optional Bedrock uses `AWS_BEARER_TOKEN_BEDROCK`, model `global.amazon.ergo-1.0`, and `reasoning_effort: "medium"` against `https://bedrock-runtime.<region>.amazonaws.com/openai/v1`. Region defaults to `AWS_REGION`, then `AWS_DEFAULT_REGION`, then `us-east-1`. Bedrock is not required for the walkthrough. If a live target is selected and its credential is missing, the server stays in recorded demo mode and says so.

## What this desk does not claim

Amazon's announcement says Ergo generates over 400 output tokens per second on Bedrock, served on Trainium3. Turbo, a limited preview on Trainium3 plus Trainium3SR, is quoted at 2,200 output tokens per second. Those figures are Amazon's published Bedrock and Turbo numbers. They are not on the measurement panel and they are not what the recorded walkthrough shows. Turbo pricing was not announced. This app does not download the weights.

## Unverified

Left isolated in `server/complete.ts`, `server/openrouter.ts`, and `server/bedrock.ts`. No live OpenRouter or Bedrock call was made in this environment (no `OPENROUTER_API_KEY`).

1. OpenRouter's model object did not list `supported_efforts` for `amazon/ergo-1.0` when the plan was written. The request uses Bedrock's `low|medium|high` set on OpenRouter's `reasoning.effort` field. Whether OpenRouter accepts that object for Ergo was not confirmed with a live call.
2. Whether `reasoning.max_tokens` is honored for Ergo. This desk does not send it.
3. Whether a provider returns reasoning text on `delta.reasoning` or `delta.reasoning_content`. Both are read if present. Absence is fine.
4. Whether a stream chunk's `provider` string matches the OpenRouter tags `amazon-bedrock/global`, `amazon-bedrock/us`, and `morph/fp4`. Unknown values fall back to the assumed $1/$3 rate.
5. Which region must appear in the Bedrock OpenAI-compatible base URL for `global.amazon.ergo-1.0`. The path shape is the model card's sample. It was not called.
6. OpenRouter's public latency table at plan time (about 140 tok/s P50 on Bedrock, lower on Morph) is a snapshot, not a promise, and it is not shown as this desk's measurement.
