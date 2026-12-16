# Raw Signal Router: PLAN

Sources (read 2026-12-16, ~2:30 PM IST):

- Model page: https://aistudio.google.com/docs/models/gemini-decision-2
- Decisions API guide: https://aistudio.google.com/docs/decisions-api (Input, Documents, Audio, Video, Limits, Limitations)
- Changelog: https://ai.google.dev/gemini-api/docs/changelog (December 15, 2026: Gemini Decision 2 released alongside Gemini Decision 1 on the Decisions API, `v1beta`; Gemini Decision 1 released November 11, 2026)
- Pricing: https://ai.google.dev/gemini-api/docs/pricing#gemini-decision-2
- Rate limits: https://ai.google.dev/gemini-api/docs/rate-limits#gemini-decision-2
- Blog: https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-decision-2/ (Dec 15, 2026)
- Tracker source post: https://x.com/OfficialLoganK/status/2132955991616741488 (15 Dec 2026, 9:48 PM UTC = 16 Dec 2026, 3:18 AM IST)
- npm registry for `@google/genai`

## Goal

Drop in mixed files (a voicemail clip, a PDF invoice, a screenshot, a short video). **Gemini Decision 2** routes each file to a queue (billing / bug / sales / spam), answers a yes/no check and gives a 1–5 urgency score, working from the raw files. Show per-decision latency and a running cost meter where output stays at $0, plus a batch mode for 20+ files. With no key, the desk replays recorded sample results, clearly labeled.

## Verified facts

### Model and API

- Model ID: **`gemini-decision-2`**, on the **Decisions API** (`v1beta`). Released **December 15, 2026**.
- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/decisions`, header `x-goog-api-key: $GEMINI_API_KEY`. SDK: `ai.decisions.create({ model, input, questions })` with `new GoogleGenAI({ apiVersion: "v1beta" })`. Docs say SDK 3.2 or later.
- Inputs (model page): **Text, Image, Video, Audio, and PDF**. Output: calibrated probabilities, **0 output tokens**. Input limit **262,144** tokens. Up to **1,000 questions per request**.
- How files are passed: `input` is a string, a content block, or an array of blocks (`text`, `image`, `audio`, `video`, `document`), the same block schema as the Interactions API. Each media block has `data` (base64) or `uri`, plus `mime_type`.
  - Image: png, jpeg, webp, heic, heif, gif, bmp, tiff; optional `resolution` (`low`, `medium`, `high`, `ultra_high`).
  - Audio: wav, mp3, mpeg, aiff, aac, ogg, flac, m4a, opus, webm, l16, alaw, mulaw.
  - Video: mp4, mpeg, mov, avi, webm, wmv, x-flv, 3gpp; optional `resolution`.
  - Document: `application/pdf`.
  - Inline base64 up to 100 MB per request, **50 MB for PDFs**. URIs: Files API URIs, public YouTube URLs (video), public or signed HTTPS URLs (up to 15 MB per external URL). No `gs://`.
  - Audio docs: "The model evaluates spoken words, pacing, and vocal tone without a separate transcription step". PDF docs: "The model reads text, tables, charts, and page layouts together."
- Question types:
  - `noul` (yes/no): returns `noul` (0 to 1 on Decision 2) and `confidence`.
  - `choice` (2 to 255 options): returns `choice`, `probabilities`, `confidence`.
  - `score` (2 to 255 ordered levels, indexed from 0): returns `score` (probability-weighted expected level index, can be fractional), `probabilities`, `legend`, `confidence` (spread-aware on Decision 2).
- Response: `{ answers: { <key>: ... }, usage: { total_input_tokens, input_tokens_by_modality, total_output_tokens: 0, total_tokens } }`.
- Questions are scored independently in one pass; instructions are text only. Structured outputs, text generation, function calling, caching, and the Batch API are **not supported** for this model.

### Price and free tier

- Pricing page: input (text, image, video, audio, PDF) **Free of charge** on the Free Tier, **$0.10 per 1M tokens** on the Paid Tier. Output: "Not applicable (0 output tokens)" on both. "Each request bills shared input tokens once, regardless of question count. Each question adds tokens for its own instructions, criteria, and formatting". Batch API isn't supported.
- The source post's "$0.10 per 1M input tokens and $0 for output tokens, with a free tier" matches the pricing page.
- Rate limits: Free 200 RPM, 50,000 TPM, 10,000 RPD. Tier 1 4,500 RPM, 3M TPM, 150,000 RPD.

### Claims (label as claims)

- Blog: "lowers end-to-end API latency to 120-170 ms"; "frontier on the Artificial Analysis Decision Index" (score 79); up to 256K tokens. Source post: "e2e latency of 120-170 ms + a 256K context window". These are Google's claims. The demo's latency is its own measured round trip and must be labeled as measured from this app, not as Google's figure.

### SDK and age gate (`minimumReleaseAge = 259200`)

| Package | Pin | Published (UTC) | Gate on 16 Dec 2026 |
| --- | --- | --- | --- |
| `@google/genai@3.10.0` (latest) | — | 2026-12-15T20:41:04Z (16 Dec 2026, 2:11 AM IST) | **too new** until 18 Dec 2026, 8:41 PM UTC (19 Dec 2026, 2:11 AM IST) |
| **`@google/genai@3.9.0`** | **exact 3.9.0** | 2026-12-10T00:17:09Z (10 Dec 2026, 5:47 AM IST) | clears (~6.4 days). Apache-2.0. Has `ai.decisions.create` (`Decisions_2`). Integrity `sha512-IJmV+iCOjuV41C96fj/liWrCoFNH0rb894MP05fHitAfTBOrGGlt3hNSW1wQiTDHwmBDN+XyQzd66eGzFtub2A==` |

Do not vendor. Reuse the shared Vite/shadcn pins from Nano Banana Layers; keep `lucide-react@1.69.0` (1.92.0 and 1.93.0 are under 3 days old).

## Request shape for one file

```js
const result = await ai.decisions.create({
  model: "gemini-decision-2",
  input: [
    { type: "text", text: "Inbound item. Route it." },
    { type: "audio", data: audioB64, mime_type: "audio/wav" }, // or image / video / document
  ],
  questions: {
    queue: {
      type: "choice",
      instructions: "Which queue should handle this item?",
      criteria: {
        billing: "Invoices, payments, refunds, charges.",
        bug: "Something is broken or not working.",
        sales: "Pricing, demos, buying, upgrades.",
        spam: "Unsolicited marketing, scams, irrelevant promotions.",
      },
    },
    needs_human: { type: "noul", instructions: "Does this item need a human to reply today?" },
    urgency: {
      type: "score",
      instructions: "How urgent is this item?",
      criteria: ["Not urgent.", "Low urgency.", "Normal urgency.", "High urgency.", "Critical, act now."],
    },
  },
});
```

One request per file, so each file gets its own latency and token count. The 1–5 urgency shown is `score + 1`, because score levels are indexed from 0. Say so in the UI.

## Honest design

- **Live mode** (key set, user opts in): real Decisions API calls. Latency is measured wall-clock by the server around the call and labeled "measured round trip". Cost = `usage.total_input_tokens × $0.10 / 1M`; output cost is $0 because `total_output_tokens` is 0. If the key is on the free tier, actual charge is $0; show the paid-tier estimate and label it "paid-tier estimate".
- **Recorded mode** (default, no key): bundled sample results. If they are not captured from real API calls, label them **"recorded fixture (hand-authored)"**, including their latency and token numbers. If real responses were captured, label them "recorded Gemini Decision 2 output" and keep the raw responses.
- "No transcription or OCR step" means the app sends the raw file to the model. Do not add a transcription or OCR library. It is a description of the pipeline, not a claim about internal model processing.
- "Batch mode" is the app sending many files (20+) as separate requests with limited concurrency. It is not the Gemini Batch API, which this model doesn't support.
- Sample media must have clear licensing: generate every sample ourselves (script-drawn screenshots, script-built PDF invoices with fictional companies, synthesized or self-recorded audio, short videos rendered with ffmpeg from our own frames). Record the license as "Generated for this demo, CC0" in `fixtures/LICENSES.md`. No third-party media without a documented license.

## Single-user MVP

In:

- Drop zone for audio, PDF, image, video; bundled sample set of 20+ files across the four types, with a "Load sample batch" button.
- Per-file result card: file type, queue with probabilities, yes/no with `noul` and confidence, urgency 1–5 with confidence, latency, input tokens.
- Queue columns (billing / bug / sales / spam) that fill as results arrive.
- Meters: per-decision latency, running input tokens, running cost, output cost shown as $0.
- Batch mode: run all sample files with bounded concurrency (for example 4 at a time), progress, summary counts per queue.
- Mode banner: recorded / live; model `gemini-decision-2`; run command `cd apps/raw-signal-router && bun install && bun run dev`.
- Key stays on the Bun server; never sent to the browser.
- One root README Demos row.

Out: transcription/OCR libraries, Gemini Batch API, Files API uploads (use inline base64 for small samples), storing results, deployment, weakening bunfig.

## Architecture

```
Vite + React + shadcn desk
  DropZone + sample batch
  Queue columns
  Result cards
  Meters: latency, tokens, cost (output $0)
    ──▶ POST /api/decide  { mode, file: { name, mime, dataBase64 } }
       ◀── { mode, provenance, answers, usage, latencyMs, costUsd }

server/
  env.ts        GEMINI_API_KEY; recorded default
  recorded.ts   recorded results + provenance
  gemini.ts     @google/genai@3.9.0, v1beta, decisions.create
  route.ts      map file mime -> input block type; build questions
  cost.ts       tokens -> USD
fixtures/
  media/        generated samples (audio, pdf, png, mp4)
  results/      recorded results keyed by file name
  LICENSES.md
```

Generate samples at build time with scripts, or commit them. If ffmpeg is spawned, kill the **process group** on timeout/cancel and **cancel stream reads** (PR #20).

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn/ui**: one-screen desk.
- **`@google/genai@3.9.0`**: server-side Decisions API calls, live only.
- **zod**: request validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` before installing, pin `@google/genai@3.9.0`. Prove install and build.
2. Generate 20+ licensed sample files and recorded results with provenance labels.
3. Result cards, queue columns, meters in recorded mode.
4. Batch mode with bounded concurrency and progress.
5. Live adapter, opt-in, measured latency, cost from usage, fallback to recorded with a notice.
6. Tests, README, media, one root README row.

## Acceptance criteria (cloud agent)

- `cd apps/raw-signal-router && bun install && bun run dev` works with no key, in recorded mode.
- `bun install` leaves `bun.lock` unchanged; `bun test` and `bun run build` pass. Tests cover: mime-to-block mapping, question shape, urgency `score + 1`, cost math with output $0, recorded labels, and that the key never reaches client bundles or responses.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the running desk, including the batch run.
- Touch **only** `apps/raw-signal-router/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`. Pin `@google/genai` to `3.9.0` until `3.10.0` clears the gate.
- If any vendored or third-party `dist/` is added, un-ignore it in the app `.gitignore` (PR #21). The app's own Vite `dist/` stays ignored.
- Subprocesses, if any: process-group kill and cancelled stream reads (PR #20).
- Verify from a **fresh clone** or fresh worktree of the PR head.
- Honest labels: recorded results say recorded and whether hand-authored; latency in recorded mode is labeled recorded; Google's 120–170 ms and benchmark figures are labeled claims; sample media licenses listed.

## Deferred

Live run with a real key, captured real responses, Files API for large media, deployment.

## Post notes

Honest framing: recorded fixtures unless a key is used. Verified handles: `@GoogleDeepMind` (id `4783690002`), `@GoogleAI` (id `33838201`), `@GoogleAIStudio` (id `1742923424056713217`), all verified business.
