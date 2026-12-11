# Qwen4 Screenshot to Issue: PLAN

Sources (read 2026-12-11, ~06:00 UTC / 11:30 AM IST):

- Hugging Face model card and API: [Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B). `createdAt` 2026-12-03T02:45:46.000Z (3 Dec 2026, 8:15:46 AM IST). `lastModified` 2026-12-08T06:25:25.000Z. Card license `apache-2.0`. `LICENSE` file is Apache License Version 2.0. Pipeline `image-text-to-text`. Tag `qwen4_moe`.
- Ollama library: [ollama.com/library/qwen4](https://ollama.com/library/qwen4) and tag [qwen4:35b-a3b](https://ollama.com/library/qwen4:35b-a3b). Readme says License: Apache 2.0. Tags list input as **Text, Image** (not video).
- OpenRouter models API `https://openrouter.ai/api/v1/models` and page [openrouter.ai/qwen/qwen4-35b-a3b](https://openrouter.ai/qwen/qwen4-35b-a3b).
- npm registry `time` for `openai`, `ollama`, and the shared Vite/shadcn set (age gate = 3 days = 259200s; checked 2026-12-11).

The model weights are not an npm package, so the 3-day npm age gate does not apply to the weights. JS dependencies must still clear `minimumReleaseAge = 259200`. Do not vendor model weights.

## Goal

A one-screen desk: drop a **screenshot** (or a short **clip**) of a UI bug and get an **editable GitHub issue draft** (title, description, steps, expected vs actual, labels). A meter shows **tokens/sec** and **time to first token**. A toggle chooses **local Ollama** (`qwen4:35b-a3b`) or **OpenRouter** (`qwen/qwen4-35b-a3b`). With no Ollama and no `OPENROUTER_API_KEY`, the desk plays a **recorded fixture** and labels every meter number **recorded**.

## Verified facts

### Model

- Official name: **Qwen4-35B-A3B**, weights `Qwen/Qwen4-35B-A3B` (and an FP8 build). License: **Apache 2.0**.
- Hugging Face overview: "Number of Parameters: 35B with 3B activated, plus 20B n-gram embedding and 2B MTP". Type: "Causal Language Model with Vision Encoder". Context Length: **1,048,576 natively**.
- Card note: "Update (2026/12/07): The Multi-Token Prediction (MTP) module has been updated to improve generation speed; the main model weights remain unchanged".
- Ollama readme highlights (claims, not measured here): hybrid linear and sparse attention, native 1M-token context, four reasoning effort levels **xhigh, high (default), low and off**.
- OpenRouter description: open-weight multimodal, "3B active / 35B total", reads images and video as well as text. Architecture modality: **`text+image+video->text`**. Released field on the OpenRouter page: **Dec 4, 2026**. Model `created` unix `1796350868` = **2026-12-04T02:21:08Z** (4 Dec 2026, 7:51:08 AM IST).

### Install and run

- Ollama: **`ollama run qwen4:35b-a3b`**. Tag `qwen4:35b-a3b` digest `459a8d86cc84`, **36GB - 37GB**, 1M context, **Text, Image** input, listed "1 week ago" on the tags page. `qwen4:latest` is the same digest. Other tags: `q4_K_M` 37GB, bf16 114GB, mlx nvfp4 36GB.
- OpenRouter id: **`qwen/qwen4-35b-a3b`**. Live API pricing (checked 2026-12-11): prompt **$0.024 / 1M**, completion **$0.144 / 1M**, cache read **$0.0012 / 1M**. Do not use the older third-party $0.06 / $0.36 figures. Context 1,048,576. A TEE variant `qwen/qwen4-35b-a3b:tee` exists; do not use it.
- Local API: Ollama `http://127.0.0.1:11434/api/chat` (images as base64) or the OpenAI-compatible `/v1`. OpenRouter: `https://openrouter.ai/api/v1/chat/completions` with `OPENROUTER_API_KEY`.

### Claims we may show, labeled as claims

Only if shown, label them as the publisher's claims, not this desk's measurements: Apache 2.0, 35B total / 3B active, 1M context, vision. Do not show benchmark scores from the model card as demo results.

## Open questions

- Ollama tags advertise **Text, Image**, while OpenRouter advertises **video** input. A clip on the Ollama path should be handled by sampling frames in the browser/server and sending images, unless a live Ollama call proves video works. Do not claim Ollama accepts video.
- Whether OpenRouter streaming returns usage before the end, and whether reasoning tokens are included in completion counts. Measure time-to-first-token on the client/server clock as time from request start to the first content token. Compute tokens/sec from reported `completion_tokens` (or Ollama `eval_count`) divided by generation time after the first token, and say which counter was used. If a counter is missing, label the rate an estimate.
- Default reasoning is **high**. For a short issue draft, prefer `low` or off if the provider accepts it, and record the setting. Do not default to `xhigh`.
- The cloud-agent environment is unlikely to have a 36 GB local model. Recorded mode is the path for the PR video.

## Age-compliant pins (bunfig minimumReleaseAge = 259200)

Never weaken `bunfig.toml`.

| Package | Pin | Published (UTC) | Gate on 11 Dec 2026 |
| --- | --- | --- | --- |
| **`openai@7.71.0`** | **7.71.0** | 2026-12-05T04:31:40.227Z (5 Dec 2026, 10:01 AM IST) | clears; newest stable that qualifies |
| `openai@7.72.0` (latest) | — | 2026-12-09T22:31:48.603Z | **too new** until 13 Dec 2026, 4:01 AM IST |
| `ollama@0.6.4` | optional | 2026-09-29T01:42:47.987Z | clears, but **do not add it**; call Ollama with `fetch` or the `openai` client against the local OpenAI-compatible endpoint |

Reuse the shared Vite/shadcn set already in tree: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `zod@4.6.7`, `lucide-react@1.69.0` (do not bump to 1.85.0+), `shadcn@4.23.0`, and the same ESLint set as Freehand Meter Lab.

## Single-user MVP

In:

- Drop zone for a screenshot (png/jpeg/webp). Optional short clip: sample a few frames and send those images. Keep fixture screenshots in the repo, clearly labeled fixtures.
- **Editable issue draft**: title, body (steps to reproduce, expected, actual), labels. Copy button. Do **not** create a real GitHub issue and do not call the GitHub API.
- Provider toggle: **Ollama** vs **OpenRouter**. If the chosen live provider is unavailable, fall back to recorded and say so.
- Meter: time to first token, output tokens/sec, elapsed time, provider, model id. Recorded numbers labeled **recorded**.
- Recorded mode is the **default** even if a key is present, so a paid call is opt-in.
- Banner: `cd apps/qwen4-screenshot-to-issue && bun install && bun run dev`; model Qwen4-35B-A3B; Apache 2.0; recorded vs live; fixture screenshots.
- One root README Demos row. At least one screenshot and one mp4 (**h264 / yuv420p**) of the running desk: drop fixture, recorded draft appears and is edited, meter visible, toggle shown.

Out: downloading the 36 GB weights as a required step, creating GitHub issues, weakening bunfig, claiming card benchmarks, video upload as a required Ollama feature, deployment.

## Architecture

```
Vite + React + shadcn desk
  DropZone + preview
  IssueDraft editor
  Meter (TTFT, tok/s, elapsed) — label recorded
  Provider toggle: Ollama | OpenRouter
    ──▶ POST /api/draft   { provider, image|frames, mode: recorded|live }
       ◀── streamed draft + meter

server/
  env.ts        OPENROUTER_API_KEY, OLLAMA_HOST, recorded default
  recorded.ts   fixture drafts + recorded meter
  ollama.ts     local chat with images
  openrouter.ts openai@7.71.0, baseURL https://openrouter.ai/api/v1
  meter.ts      TTFT and tok/s from stream timing + usage

fixtures/
  screenshots/  hand-authored UI bug images
  drafts/       recorded issue drafts and meter numbers
```

Keys stay on the server. If a subprocess is ever spawned (for example ffmpeg frame extraction), kill the **process group** on timeout/cancel and **cancel stream reads** (lesson from PR #20). Prefer in-process frame sampling so no subprocess is required.

## Stack (one line each)

- **Bun** + **Vite + React + TS** + **shadcn/ui**: one-screen desk.
- **`openai@7.71.0`**: OpenRouter chat completions. Ollama can use `fetch`.
- **zod**: request validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` **before** any install, pin `openai@7.71.0` and the shared desk set. Prove `bun install` and `bun run build`.
2. Author fixture screenshots and recorded drafts, including meter numbers labeled recorded. Wire recorded playback as the default.
3. Add live adapters for Ollama and OpenRouter, opt-in, with clear unavailable-provider fallback. Measure TTFT and tok/s; do not invent usage.
4. Build the desk: drop, editable draft, meter, toggle, banner.
5. Validate, capture media, append one README row.

## Acceptance criteria (cloud agent)

- `cd apps/qwen4-screenshot-to-issue && bun install && bun run dev` works with no key, in recorded mode.
- `bun install`, `bun test`, and `bun run build` pass. `bun install` does not rewrite `bun.lock`.
- Touch **only** `apps/qwen4-screenshot-to-issue/` plus **one** new row in the root README Demos table. Never create a new repo. Open **exactly one PR**.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the running desk.
- Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not bump `openai` to `7.72.0` or later until that publish time clears the gate. Do not bump `lucide-react` to `1.85.0` or later until those dates clear.
- If any vendored or third-party `dist/` is added, un-ignore it in the **app** `.gitignore` (lesson from PR #21). The app's own Vite `dist/` stays ignored.
- Subprocesses, if any: process-group SIGKILL on timeout/cancel, and cancel stdout/stderr reads so tests cannot hang (lesson from PR #20).
- Before finishing, verify from a **fresh clone** (or a fresh worktree) of the PR head: install, test twice, build.
- Honest labels: recorded meter numbers say **recorded**; publisher claims are labeled claims; the draft is not posted to GitHub.

## Deferred

Local 36 GB Ollama run in CI, real GitHub issue creation, `openai@7.72.0` until it clears the gate, video as a native Ollama input, deployment.

## Post notes

Honest framing: a screenshot-to-issue-draft desk for **Qwen4-35B-A3B**, with a recorded fixture walkthrough unless Ollama or OpenRouter is actually used. Tag at most three verified handles. Verified: `@Alibaba_Qwen` (id `1753339277386342400`, business), `@AlibabaGroup` (id `2694564780`, business). Do not tag unverified `@Qwen_AI` or unverified `@alibabacloud`.
