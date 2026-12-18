# Raven Trajectory Eval

Grade an agent trajectory with **raven-1** (`langchain/raven-1:free`) on OpenRouter's Decisions API. Pick a failing run, ask yes/no, choice, and rubric questions, and jump from each evidence chip to the cited turn or tool call.

```bash
cd apps/raven-trajectory-eval && bun install && bun run dev
```

Open http://127.0.0.1:5173.

The request is `POST https://openrouter.ai/api/v1/decisions` with `{ model, state, questions }`. It is not chat completions. Trajectories are stored as OpenAI Chat Completions messages. Plain `fetch` is used. There is no SDK.

## Modes

Recorded is the default and needs no key. Sample verdicts, evidence chips, latency, and token counts are labeled **recorded fixture (hand-authored)**. They were written for this demo.

A pasted trajectory has no fixture. Recorded mode says so and does not invent verdicts.

Live is opt-in. The OpenRouter key is typed in the browser, held in memory only, and cleared with Forget key. It is not written to storage, logged, or put in a URL. The browser calls the Decisions API directly. Live verdicts are labeled **live raven-1 via OpenRouter**. Latency is the **measured round trip**. `usage.cost`, when the API sends it, is labeled **reported by OpenRouter**. On 401, 402, 403, 404, 413, 422, 429, or a network error, the desk shows the error and offers recorded mode. It does not present fixtures as live.

The client tries `langchain/raven-1:free` and falls back to `langchain/raven-1` only after a 404 whose message says the model is unknown.

## Questions

`noul` is yes/no. `choice` takes 2 to 16 options. `score` is the rubric, 2 to 10 levels, lowest first. A request allows at most 10 questions. A refusal or a missing answer is **not answered**.

Rubric levels are indexed from 0. The card shows `score + 1` of N and says so.

## Claims

The cost strip quotes LangChain: 77.3 vs Opus 5.5 85.3, $1.14 vs $497 per 1,000 trajectories, 90% of Opus 5.5's accuracy at 450x lower cost, and 5M tokens. Each figure is tagged **LangChain claim** and links to the source. This desk does not measure accuracy. A ~0.5 s figure is not shown as a LangChain claim.

## Samples

Four fictional runs live in `fixtures/runs/`. Licenses are in `fixtures/LICENSES.md`. Generated for this demo, CC0.
