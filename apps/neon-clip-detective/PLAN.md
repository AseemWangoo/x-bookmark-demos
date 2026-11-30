# Neon Clip Detective: PLAN

Sources (read 2026-11-30, ~04:47 UTC / 10:17 AM IST). Context7 monthly quota was already exceeded this session, so library docs were taken from official Google pages and the unpacked `@google/genai@3.6.1` tarball, not Context7.

- Official Gemini API model page: [ai.google.dev/gemini-api/docs/models/gemini-4-neon](https://ai.google.dev/gemini-api/docs/models/gemini-4-neon) and the same content at [aistudio.google.com/docs/models/gemini-4-neon](https://aistudio.google.com/docs/models/gemini-4-neon) (input/output modalities, 1M context, pricing, supported / unsupported features)
- Official function calling (multimodal function results, Files API `uri` vs inline `data`, document page slicing): [ai.google.dev/gemini-api/docs/function-calling](https://ai.google.dev/gemini-api/docs/function-calling) and Philipp Schmid's deep link [aistudio.google.com/docs/function-calling#multimodal](https://aistudio.google.com/docs/function-calling?e=0#multimodal)
- Official thinking / `thinking_level` table: [ai.google.dev/gemini-api/docs/thinking](https://ai.google.dev/gemini-api/docs/thinking)
- Unpacked npm tarball `@google/genai@3.6.1` (`package.json`, `dist/genai.d.ts`): `FunctionResponse` / `FunctionResponsePart` / `FunctionResponseBlob` / `FunctionResponseFileData`, `VideoMetadata` / `AudioMetadata` / `DocumentMetadata`, Interactions `function_result` content blocks (`AudioContent`, `VideoContent`, `DocumentContent`) and static `processing` offset fields
- npm registry `time` for `@google/genai` and the shared Vite/shadcn set (age gate = 3 days = 259200s; checked 2026-11-30T04:47:30Z / 10:17 AM IST)
- Feature post: [@_philschmid](https://x.com/_philschmid/status/2124929125974450503) (2026-11-23T18:12:37Z / 24 Nov 2026, 12:42 AM IST) — "document, audio, video function results in the Gemini API"
- Tracker / swarm post (does not specify request shape): [@googledevs](https://x.com/googledevs/status/2125670791333515611) (2026-11-25T19:19:44Z / 26 Nov 2026, 12:49 AM IST)

The model page links to a "What's new in Gemini 4 Neon" guide. Guessed slugs (including `https://ai.google.dev/gemini-api/docs/gemini-4-neon`) returned 404 in this session. Do not invent that URL.

## Goal

A one-screen **Clip Detective**. The user drops a short **video**, **audio clip**, or **PDF**, asks a question ("when does the speaker mention pricing?", "which slide shows the chart?"), and **Gemini 4 Neon** answers with **clickable timestamps or page numbers** plus a **tool-call trace** of each media chunk it inspected. Live mode uses a plain `GEMINI_API_KEY` with `@google/genai` (or REST). Tools such as `sliceClip`, `extractAudio`, and `getPage` return **real media** in the function result (the Gemini API now accepts documents, audio, and video as tool results). A **recorded demo mode** (fixtures, no key) is required for the screenshot and video.

This is a Gemini API demo, **not** Antigravity and **not** OAuth. Recorded capture must be labelled honestly.

## Verified API facts

### Model id and surface

- Official model code: **`gemini-4-neon`**. Use that exact string. Do not use Antigravity-only strings such as `gemini-4-neon-xhigh`.
- Official Gemini API limits (model page): input **1,048,576** tokens; default output **65,536**, up to **1,048,576** with long decode (`background=True` or client-side continuation). Input modalities: Text, Image, Video, Audio, PDF. Output: Text.
- Supported (model page): Function calling, Structured outputs, Thinking, Grounding with Google Search, Computer use, Code execution, URL context, Batch API.
- **Not supported** (model page): Live API, explicit context caching.
- Knowledge cutoff stated on the model page: January 2025.
- Thinking ([thinking docs](https://ai.google.dev/gemini-api/docs/thinking)): Neon defaults to **`high`**. Supported levels: **`low`**, **`medium`**, **`high`**, **`xhigh`**. `xhigh` costs more tokens and latency; do **not** default the demo to `xhigh`. For short clip questions, `high` (default) or `medium` / `low` is enough. Thinking tokens are billed as output.
- Foreground default `max_output_tokens` is 65,536. If that plus input would exceed the shared 1M window, the API caps output to the remaining space.

### Pricing and free tier (Gemini API model page — not Antigravity, not Vertex list prices)

- **`gemini-4-neon` is not available on the Free tier.** Live mode needs a paid Gemini API key.
- Paid: input **$3.00 / 1M tokens**, output **$15.00 / 1M tokens** (thinking tokens included in output pricing).
- Implicit cached input: **$0.15 / 1M**. Explicit context caching is not supported.
- Batch: 50% discount (input $1.50 / 1M, output $7.50 / 1M) — out of scope for the MVP.
- Antigravity is a **different product** (commonly cited as 512K context and plan-gated). Do not use Antigravity, OAuth, or "login with Google" as the demo path, and do not quote Antigravity limits as Gemini API facts.

### SDK pin (`@google/genai`)

- Official JS/TS package: **`@google/genai`** (Apache-2.0). `engines.node`: `>=22` in 3.6.1.
- npm `time` (UTC) as of 2026-11-30T04:47:30Z. Latest on npm is **`3.6.1`**.

  | Version | Published (UTC) | IST | 72h gate at planning time |
  | --- | --- | --- | --- |
  | `3.6.0` | 2026-11-18T07:38:23.630Z | 18 Nov 2026, 1:08 PM | old enough |
  | **`3.6.1`** (latest) | **2026-11-18T22:24:12.732Z** | **19 Nov 2026, 3:54 AM** | **newest that qualifies** (~270h old) |

- **Pin `@google/genai@3.6.1`.** If a newer version is published later, only bump it when its publish time is at least 259200 seconds old. Do not weaken the bunfig age gate to take a newer SDK.
- Auth: `new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })`, or REST with the documented API-key header. The Interactions API (`client.interactions.create`) is still an API-key path and is allowed. **Do not** use Antigravity or OAuth.

### Multimodal function results (the feature this demo exists to show)

Philipp Schmid's post (23 Nov 2026) and the official function-calling page describe **document, audio, and video as function results** for Gemini 3 and later, including Neon. Two request shapes exist. **Implement one live path: the Interactions API shape the official docs lead with.** Keep the generateContent shape documented below only as the typed equivalent in `@google/genai@3.6.1`; do not invent a hybrid.

**Preferred — Interactions API** (`client.interactions.create`). A tool result is a `function_result` whose `result` is an array of typed content blocks (`FunctionResultSubcontent` in 3.6.1 = `AudioContent | DocumentContent | ImageContent | TextContent | VideoContent`):

```ts
{
  type: "function_result",
  name: "inspect_document_pages", // matches the tool name
  call_id: "<id from the function_call>",
  result: [
    { type: "text", text: "Pages 14–16 of the report." },
    {
      type: "document", // or "audio" / "video" / "image"
      uri: "https://generativelanguage.googleapis.com/v1beta/files/FILE_ID",
      mime_type: "application/pdf",
      processing: {
        type: "static",
        page_options: { start_page: 14, end_page: 16 },
      },
    },
  ],
}
```

The official "Slice and inspect files in function responses" example uses a Files API `uri` plus `processing` rather than pre-slicing bytes on the client. For large video, audio, or documents the same page says: upload via the **Files API** and pass the file `uri` instead of inline `data`.

Video / audio static processing, quoted from `@google/genai@3.6.1` types (not a second official prose example; flag if a live call rejects a field):

- Video `processing`: `{ type: "static", start_offset?: "10.5s", end_offset?: "30s", fps?: number, content_layers?: ["frames" | "audio" | "transcript"] }`
- Audio `processing`: `{ type: "static", start_offset?: "10.5s", end_offset?: "30s" }`
- Offsets are a decimal number of seconds plus an `"s"` suffix. `start_offset` must be non-negative; `end_offset` must be greater than `start_offset` when both are set.
- Video processing may also be `"static"` or `"agentic"` (official function-calling page). Use **`static`** when the tool already chose a time range.

Inline alternative: set `data` (base64) instead of `uri` on the same block types. Prefer `uri` once a file would make the request large.

**Typed generateContent equivalent** (`FunctionResponse` in 3.6.1) — official function-calling docs currently lead with Interactions, not this REST shape. A forum repro on a *different* model is not a Neon source. If you ever use `models.generateContent` instead of Interactions (not the plan), the 3.6.1 types are:

```ts
{
  id: "<function call id>",
  name: "sliceClip",
  response: { output: { start: "12.5s", end: "18s" } },
  parts: [
    {
      inlineData: { mimeType: "video/mp4", data: "<base64>" },
      // or fileData: { fileUri, mimeType }
      videoMetadata: { startOffset, endOffset, fps, contentLayers },
      // audioMetadata: { startOffset, endOffset }
      // documentMetadata: { startPage, endPage, contentLayers } // 1-indexed inclusive
      mediaProcessing: "STATIC", // or "AGENTIC"; video only
    },
  ],
}
```

Thought signatures are required across the tool loop. On the Interactions API they live on `thought` steps (not on standard function calls). Follow the [thinking docs](https://ai.google.dev/gemini-api/docs/thinking); do not drop signatures between hops.

### MIME types (Interactions unions in `@google/genai@3.6.1`)

- Audio: `audio/wav`, `audio/mp3`, `audio/aiff`, `audio/aac`, `audio/ogg`, `audio/flac`, `audio/mpeg`, `audio/m4a`, `audio/l16`, `audio/opus`, `audio/alaw`, `audio/mulaw`, `audio/webm`
- Video: `video/mp4`, `video/mpeg`, `video/mpg`, `video/mov`, `video/avi`, `video/x-flv`, `video/webm`, `video/wmv`, `video/3gpp`
- Documents: this demo only needs **`application/pdf`**. The SDK union also lists several Office types; do not expand the MVP to them.

Fixture media should use `video/mp4`, `audio/mpeg` or `audio/wav`, and `application/pdf`.

### Size limits (do not invent a single number)

Official Gemini API video / Files pages describe several thresholds that do **not** all agree:

- Inline media is often described as under **100 MB**.
- One video-understanding note says to use the Files API when the **total request is larger than 20 MB**.
- Files API upload caps are commonly cited as **20 GB (paid)** / **2 GB (free)**. Neon itself is not on the Free tier; treat the free upload cap as unverified for this paid model.
- Some Files documentation also mentions a **50 MB PDF** limit.

Cloud / Vertex pages that mention **256 MB** GenerateContent inline parts are a **different surface**. Do not use them as Gemini API limits.

**Demo rule:** keep fixture and live-demo files small (a few MB, a short clip, a few PDF pages). If a live upload would push the request over 20 MB, use the Files API and pass `uri`. Do not claim a single official maximum in the UI.

## Open questions (do not invent; isolate behind the adapter)

- Exact published URL of the "What's new in Gemini 4 Neon" page (model page links to it; guessed slugs 404'd here).
- Whether a generateContent `functionResponse.parts[].inlineData` live call on **`gemini-4-neon`** matches the 3.6.1 types. The official prose example is Interactions. Stick to Interactions unless you quote a successful official Neon generateContent sample.
- How accurately Neon cites timestamps / pages when the media arrived as a **function result** rather than as the user turn. Do not promise frame-accurate quotes. Show the ranges the tools requested, and treat model-cited times/pages as model output.
- Precise Files API vs inline size table for Neon (see conflicts above).
- Context7 was unavailable (quota exceeded); if a later build cites Context7, it must still agree with the official pages above.

## Age-compliant pins (bunfig minimumReleaseAge = 259200)

**Feature pin: `@google/genai@3.6.1`.** Do not bump until a newer publish time clears 259200 seconds. Do not add Vertex-only or Antigravity SDKs.

Reuse the shared Vite/shadcn set already in tree: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `@vitejs/plugin-react@5.2.0`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `@tailwindcss/vite@4.3.4`, `@types/bun@1.4.4` (1.4.5 also clears the gate), `@types/node@24.19.2`, `@types/react@19.1.13`, `@types/react-dom@19.1.9`, `zod@4.6.7`, `sonner@2.0.8`, `lucide-react@1.69.0` (`1.81.0`, published 2026-11-26T06:17:21Z, is the newest lucide that also clears the gate; **`1.82.0`** from 2026-11-27T06:13:41Z and later do **not**), `@base-ui/react@1.9.0`, `@fontsource-variable/geist@5.3.0`, `shadcn@4.23.0`, `class-variance-authority@0.7.1`, `cn@0.5.2`, `next-themes@0.4.6`, `tw-animate-css@1.4.0`, `eslint@9.36.0`, `@eslint/js@9.36.0`, `eslint-plugin-react-hooks@5.2.0`, `eslint-plugin-react-refresh@0.4.20`, `globals@16.4.0`, `typescript-eslint@8.44.0`.

Optional UI-only pin, if needed to render PDF page previews: `pdfjs-dist@6.5.438` (already used in-tree by OCRia Table Lens; reconfirm it still clears the gate before adding). Do not add Playwright unless its resolved version already clears the gate — `bun test` unit/API tests are the required suite.

## Single-user MVP

In:

- **Drop zone** for one short file: video (`video/mp4`), audio (`audio/mpeg` or `audio/wav`), or PDF (`application/pdf`). Show a player or page preview, duration / page count, and a question box. Ship **original fixture media** (no copyrighted clips or third-party decks) plus canned questions: e.g. "when does the speaker mention pricing?", "which slide shows the chart?".
- **Recorded demo mode** (default when `GEMINI_API_KEY` is missing, and always available as an explicit toggle): replay a fixture tool-call trace and answer. **No network call to Google.** The banner must say **recorded demo mode**. This is the path used for the required screenshot and mp4.
- **Live mode** (optional, paid key only): `GEMINI_API_KEY` + `@google/genai@3.6.1` + model `gemini-4-neon` + Interactions API. Upload via the Files API when needed. Neon is not on the Free tier — say so in the README and banner.
- **Tools the model may call** (declare these; do not invent extra tools in the MVP):
  - `sliceClip({ start, end })` — return a **video** function result with `processing: { type: "static", start_offset, end_offset }` (offsets like `"12.5s"`).
  - `extractAudio()` — return an **audio** function result (or a video result with `content_layers: ["audio"]` if the source is video). Use audio `processing` offsets when a range was already chosen.
  - `getPage({ n })` — return a **document** function result with `processing: { type: "static", page_options: { start_page: n, end_page: n } }` (1-indexed, inclusive, as in the official slicing example).
- Each tool result must include the media (`uri` or inline `data`) plus a short text label of the range inspected. The UI **tool-call trace** lists every call (name, args, range / page) in order.
- **Answer pane**: model text with **clickable timestamps** (seek the fixture/live player) and **clickable page numbers** (jump the PDF preview). If the model cites a time or page, parse conservative patterns (`mm:ss`, `12.5s`, "page 3") and link them; do not fabricate citations the model did not emit.
- **Mode banner**: `bun install && bun run dev`, pin `@google/genai@3.6.1`, model `gemini-4-neon`, recorded vs live, "Neon is not on the Gemini API Free tier", and "not Antigravity / not OAuth".
- **Run:** `cd apps/neon-clip-detective && bun install && bun run dev`.
- The cloud agent appends **one row** to the root README Demos table and includes at least one screenshot **and** one video of the recorded walkthrough (drop or load fixture, ask a question, show the tool-call trace of inspected chunks, click a timestamp or page). Video must be mp4 **h264 / yuv420p**.

Out: Antigravity / OAuth / Vertex-only auth, AI Gateway as a required path, Live API, explicit caching, Batch API, Google Search grounding, computer use, code execution, Office document types beyond PDF, a full video editor, real-time streaming capture, Playwright e2e unless a gate-clear version is already in tree, deployment, any claim that Neon is free.

## Architecture

```
Vite + React + shadcn desk
  DropZone + Player / PdfPreview + QuestionBox
  AnswerPane (clickable times / pages) + ToolTrace
    ──▶ GET  /api/mode          recorded | live (never leaks the key)
    ──▶ POST /api/ask           question + fixture id or uploaded file
       ◀── JSON AskView

server/
  gemini.ts           GoogleGenAI({ apiKey }); interactions.create tool loop
  tools.ts            sliceClip / extractAudio / getPage → function_result blocks
  files.ts            optional Files API upload; prefer uri when request would be large
  recorded.ts         fixture transcripts, tool traces, answers (no Google calls)
  env.ts              GEMINI_API_KEY, MODEL=gemini-4-neon, DEMO=1

shared/
  fixtures/           short original mp4, wav/mp3, pdf + recorded traces
  types.ts            AskView, TraceEvent, Citation

Do not commit secrets. Do not log the API key.
```

Keep `@google/genai` and the API key on the server. The browser never sees the key. Recorded mode must work with the key unset.

## Stack (one line each)

- **Bun**: repo standard; `bun install && bun run dev`.
- **Vite + React + TS** (`bunx create-vite`, skip install, write `bunfig.toml` before `bun install`): one-screen desk, fast capture.
- **shadcn/ui minimalist + Tailwind**: Card, Badge, Button, ScrollArea, Input, Tabs, Tooltip, Sonner on demand.
- **`@google/genai@3.6.1`** (server-only, live path): `GoogleGenAI` + `client.interactions.create` with multimodal `function_result` blocks.
- **zod**: request, tool-argument, and response validation.
- **`pdfjs-dist`** (optional, UI-only): render fixture / uploaded PDF pages so page citations can jump.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` **before** any install, pin the dependency set (including `@google/genai@3.6.1`), prove `bun install` and `bun run build`.
2. Author original fixture media (short video with a spoken "pricing" beat, short audio, few-page PDF with a chart on a known page) and a recorded tool-call trace + answer for at least one question per fixture. Implement `/api/mode` and `/api/ask` recorded path. Tests: recorded mode runs with no `GEMINI_API_KEY`; traces include `sliceClip` / `extractAudio` / `getPage` with the documented result shape; citation parser links times and pages that appear in the fixture answer; `/api/mode` never returns the key.
3. Implement the live Interactions tool loop behind the same `/api/ask` contract: declare the three tools, return official `function_result` media blocks (`uri` or `data` + `processing` offsets / `page_options`), preserve thought signatures, default `thinking_level` to `high` or `medium` (not `xhigh`). If `GEMINI_API_KEY` is missing, refuse live mode and fall back to recorded. Tests may mock the Google client; do not require a real key in CI.
4. Build the desk: drop zone, fixture loader, player / PDF preview, question box, answer with clickable citations, tool-call trace, recorded-vs-live banner. `DEMO=1` may auto-advance the recorded walkthrough for capture.
5. Validate `bun test` and `bun run build`; capture a screenshot and a video (mp4 h264/yuv420p) of the **recorded** walkthrough. Label the capture as recorded demo mode. Do not record a paid live call as if it were the required fixture path.

## Build constraints (cloud agent)

- Touch **only** `apps/neon-clip-detective/` plus **one** new row in the root README Demos table. Do not edit other apps, skills, or tracker files. Never create a new repo.
- Open **one PR** against `https://github.com/AseemWangoo/x-bookmark-demos` (this repo). The PR body must include at least **one screenshot AND one video** (mp4 h264/yuv420p) of the running app exercising the recorded flow (load fixture, ask a question, tool-call trace of inspected chunks, click a timestamp or page). A scripted walkthrough is fine; the UI must still be honest that this is recorded demo mode.
- `bun install`, `bun test`, and `bun run build` must pass cleanly. Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not bump `@google/genai` past `3.6.1` unless a newer version's publish time has already cleared the 3-day gate. Do not bump `lucide-react` to `1.82.0` or later until those publish dates clear the gate.
- Honest labelling: recorded demo mode / fixture media; live path is paid `GEMINI_API_KEY` only; Neon is not on the Free tier; not Antigravity and not OAuth.

## Deferred

Newer `@google/genai` until it clears the age gate, Antigravity / OAuth, Vertex-only APIs, AI Gateway as a required path, Live API, Batch API, explicit caching, Google Search grounding, computer use, Office files beyond PDF, a real video editor, streaming capture, Playwright e2e unless a gate-clear version is already in tree, deployment, official latency or quality claims, generateContent as a second live path.

## Post notes

Honest framing: a Clip Detective on **Gemini 4 Neon** (`gemini-4-neon`) where tool results can be **video, audio, or PDF chunks**, not only JSON. The video shows **recorded demo mode** against fixture media. Live mode needs a paid Gemini API key — Neon is not on the Free tier. Do not imply Antigravity. Tag at most three verified handles: `@GoogleDeepMind` (id 4783690002, business), `@GoogleAIStudio` (id 1742923424056713217, business), `@OfficialLoganK` (id 284333988, blue) — reconfirm at post time. `@_philschmid` (id 1141052916570214400, blue) authored the function-result post but is a fourth handle; do not add it unless a handle is dropped. Tracker source `@googledevs` (id 50090898, business) is also verified and likewise extra. Do not claim frame-accurate citations or a free live demo.

