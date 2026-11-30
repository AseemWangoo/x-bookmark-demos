# Neon Clip Detective

Drop a short video, audio clip, or PDF and ask where something happens. Gemini 4 Neon can answer with timestamps or page numbers after tools return the actual media, not just JSON. The desk shows that answer and a tool-call trace of every chunk the tools inspected.

Source bookmark: [Gemini 4 Neon, @googledevs](https://x.com/googledevs/status/2125670791333515611). The function-result behavior is the one Philipp Schmid posted on 23 Nov 2026. This desk calls the Gemini API as `gemini-4-neon`. It is not Antigravity and it is not OAuth.

## Run

```bash
cd apps/neon-clip-detective
bun install
bun run dev
```

Vite is on `http://127.0.0.1:5173` and proxies `/api` to the Bun server on port 8787.

No key is required. Without `GEMINI_API_KEY` the desk stays in **recorded demo mode**. The banner says that. Recorded mode replays fixture traces and does not call Google. The screenshot and walkthrough are recorded demo mode.

`bun test` and `bun run build` cover citation parsing, offset formatting, the three fixture traces (real fixture bytes inside `function_result` blocks), the mode payload never returning a key, live-without-a-key falling back to recorded, and a mocked Interactions tool loop.

## Fixtures

Original media, not a third-party clip or deck:

- `pricing-talk.mp4` — 8.5s, h264/yuv420p. Silence, then at 0:04 the line “Pricing is three dollars per million input tokens.” Question: “when does the speaker mention pricing?” Trace: `sliceClip` 0–4s, `sliceClip` 4–8.5s, `extractAudio` on the video audio layer for 4–8.5s.
- `pricing-note.wav` — 7.5s. Silence, then at 0:04 “The pricing figure is twelve dollars.” Same question. Trace: two `extractAudio` ranges.
- `chart-deck.pdf` — three pages. The bar chart is on page 2. Question: “which slide shows the chart?” Trace: `getPage` 1, then `getPage` 2.

A different question on a fixture still replays that fixture’s inspection and says it is not an answer to the new question. An upload that is not a fixture gets one local tool result and the same disclaimer. Uploads are capped at 4 MB in recorded mode.

## What a tool result looks like

Live and recorded paths share one builder. A result is an Interactions `function_result`:

- `sliceClip({ start, end })` — `video` block, `mime_type: "video/mp4"`, `data` (base64 of the real file) or `uri`, and `processing: { type: "static", start_offset, end_offset }` with an `s` suffix (`"4s"`, `"8.5s"`).
- `extractAudio` — an `audio` block for wav/mpeg, or, when the source is video, a `video` block with `content_layers: ["audio"]` and the same static offsets.
- `getPage({ n })` — a `document` block, `application/pdf`, `processing.page_options.start_page` and `end_page` both set to `n` (1-indexed, inclusive).

Each result also has a short text label. Inline `data` is used while the file is at most 20 MB. Above that, live mode uploads with the Files API and passes `uri`. That 20 MB line is a demo rule. Official pages disagree (inline often described as under 100 MB, a video note says Files API past a 20 MB request, Files API caps cited as 2 GB free / 20 GB paid, and a 50 MB PDF mention). Do not treat any one of those as the Neon maximum. Vertex 256 MB inline limits are a different surface.

The answer pane links only `m:ss`, `12.5s`, and `page N` strings that appear in the answer text. Clicking a time seeks the player. Clicking a page jumps the PDF preview.

## Live mode

Set `GEMINI_API_KEY` on the server process and restart `bun run dev`. The browser never receives the key. Choose **Live** in the desk. The default stays recorded even when a key is present, so a paid call is opt-in.

```bash
GEMINI_API_KEY=... bun run dev
```

Optional `THINKING_LEVEL` is `low`, `medium`, or `high`. Unset, or anything else including `xhigh`, stays `high`. The model id is always `gemini-4-neon`.

The adapter is `@google/genai@3.6.1`:

- `new GoogleGenAI({ apiKey, vertexai: false })`
- `client.interactions.create` only. No `generateContent` path.
- `generation_config.thinking_level` of `high` by default
- `store: true`, then `previous_interaction_id` on later hops so thought steps stay on the stored interaction
- If an interaction id is missing, the next input is the full history, including `thought` steps and their `signature` fields, unchanged
- The same three tool declarations are sent on every hop
- At most four tool rounds

Pricing from the Gemini API model page, not Antigravity and not a Vertex list: input $3.00 / 1M, output $15.00 / 1M (thinking tokens count as output), implicit cache $0.15 / 1M. Neon is not on the Free tier. Batch pricing is out of scope.

## Implementation notes

Live mode was **not** run. This environment had no `GEMINI_API_KEY`. The loop is covered by a mock client. A mock that returns a `function_call` is not evidence that Neon accepts the block.

Unverified, left isolated in `server/gemini.ts` and `server/files.ts`:

1. The model page links to a “What’s new in Gemini 4 Neon” guide. Guessed slugs, including `https://ai.google.dev/gemini-api/docs/gemini-4-neon`, returned 404 when the plan was written. Do not invent that URL.
2. Whether a live `gemini-4-neon` Interactions call accepts `processing.start_offset` / `page_options` on a `function_result` the way `@google/genai@3.6.1` types them. The official prose sample is the Interactions shape. A generateContent `functionResponse.parts` call was not implemented.
3. How accurately Neon cites a timestamp or page when the media arrived as a function result. The UI shows the ranges the tools requested and treats model-cited times as model output. This is not frame-accurate.
4. The Files API versus inline size table for this model. See the conflicting figures above. The free-tier upload cap is unverified here because Neon is not on the Free tier.
5. Context7 was unavailable when the plan was written (quota). This README follows the official model, function-calling, and thinking pages plus the 3.6.1 typings.

`@google/genai` stays at `3.6.1` until a newer publish time is at least 259200 seconds old. `lucide-react` stays at `1.69.0`. `bunfig.toml` keeps `minimumReleaseAge = 259200`.
