# GPT-Live Studio: PLAN

Sources (read 2026-12-21, ~12:20 PM IST):

- Model page: https://developers.openai.com/api/docs/models/gpt-live-1.2
- Getting started: https://developers.openai.com/api/docs/guides/live
- WebRTC guide (GPT-Live section, Share video, Share a screen or canvas): https://developers.openai.com/api/docs/guides/voice-webrtc?api=live
- Managing sessions (speech eagerness, voices, transcripts, usage): https://developers.openai.com/api/docs/guides/live-conversations
- Delegation and tools: https://developers.openai.com/api/docs/guides/live-delegation
- Live API reference, Create session: https://developers.openai.com/api/reference/resources/live/methods/create
- Pricing: https://developers.openai.com/api/docs/pricing#live-session-duration
- Cost optimization: https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live
- Changelog, Dec 18, 2026: https://developers.openai.com/api/docs/changelog
- Launch blog: https://openai.com/index/introducing-gpt-live-1-2/
- Posts: https://x.com/OpenAI/status/2133960979360985268 (18 Dec 2026, 16:21:59 UTC = 9:51 PM IST) and https://x.com/OpenAIDevs/status/2133961310098583746 (18 Dec 2026, 16:23:18 UTC = 9:53 PM IST)
- npm registry for `openai`

## Goal

A live multimodal workbench for **GPT-Live-1.2**. The user talks to the model while showing it a sketch/architecture canvas, a screen share, or the webcam, and can switch sources mid-call. Controls set speech eagerness and voice. The workbench shows a live waveform, a transcript, and backend tool-call callouts pinned onto the canvas, plus a session cost meter labeled as an estimate from published pricing. A recorded/simulated mode is the default and needs no mic, camera or key.

## Verified facts

### Model

- Model id **`gpt-live-1.2`**. "Full-duplex voice model with live video input." Released in the API **Dec 18, 2026** (changelog).
- Inputs: audio, text, video. Outputs: audio, text. Features: streaming, function_calling. Endpoint: Live `v1/live/sessions`.
- The model page: "Send microphone audio and video over the same WebRTC connection. The caller can turn the camera on and off during the conversation."

### Session and connection API

- **WebRTC at `POST https://api.openai.com/v1/live/sessions`**: confirmed. Body is JSON `{ session: { model: "gpt-live-1.2", ... }, transport: { type: "webrtc", sdp: "<offer>" } }` with `Authorization: Bearer $OPENAI_API_KEY`. Success is `201` with `{ session: { id }, transport: { type: "webrtc", sdp: "<answer>" } }`.
- Documented browser flow (the "unified interface"): the browser creates the SDP offer and sends it to **your application server**; the server posts it to OpenAI with the project key and returns the SDP answer. "Keep the key and session configuration on your trusted server." Do not send `session.start` on the data channel. Wait for `session.started` before sending commands.
- Media: mic audio, optional video, and generated speech travel on media tracks. A data channel (`oai-events` label in the example) carries JSON events. Do not send `session.input_audio.append` over WebRTC.
- WebSocket (`wss://api.openai.com/v1/live/sessions`) and SIP are also supported. Instant Connect uses `POST /v1/live/connections` to prepare a connection ticket.
- **Ephemeral client tokens: not documented for GPT-Live.** The ephemeral-token section of the WebRTC guide is about the **Realtime API** (`/v1/realtime/client_secrets`). The Live API reference lists no client-secret endpoint, and the `openai` SDK's `live` resource has none. An unauthenticated `POST /v1/live/client_secrets` returns 404 (the same as a nonexistent path), while `/v1/live/sessions` returns 401 asking for a key. So the tiny Bun server should **relay the SDP exchange**, not mint tokens. The key still stays server-side.

### Live video, screen and canvas; toggling mid-call

- Add `connection.addTransceiver("video", { direction: "sendonly" })` **before** `createOffer()`. The offer must include a video media section with **H.264** enabled. If the first offer was audio-only, start a new session to add video.
- Start sharing: get the track, then `sender.replaceTrack(videoTrack)`. Stop: `sender.replaceTrack(null)` and stop the local track. Switch sources by attaching another track to the same sender, with no new offer. The session ID stays the same.
- Sources documented: camera (`getUserMedia`), **screen or window** (`getDisplayMedia({ video: true, audio: false })`, handle the track's `ended` event), **canvas** (`canvas.captureStream()`, keep drawing as the view changes).
- Keep context in sync with `session.instructions.append` (`delegation_id: null`, unique `event_id`): "The camera is off…" / "Sharing has resumed…", plus "Don't announce this change". Earlier frames stay part of the conversation after sharing stops.
- Limitation (OpenAI): "GPT-Live samples and resizes incoming video frames. It may miss brief movements or misread small text".

### Speech eagerness

- `session.speech_eagerness`: `low`, `medium` (default), `high`. Set **at startup**; to change it, start a new session. Read back from `event.session.speech_eagerness` on `session.started`. The blog calls it "the new speech_eagerness parameter".

### Backend delegation and function calls

- `delegation.type`: `responses` (OpenAI runs a Responses backend model) or `client` (your app runs the backend; default when omitted). Chosen at session creation.
- Responses delegation: `session.delegation.created` has `target: "responses"`; backend events arrive inside `response.event` envelopes with a `delegation_id`. Custom function calls are read from nested `response.output_item.done` items (`call_id`, `name`, `arguments`). Return `function_call_output` with the same `call_id` via `response.item.create`, then send `response.create`.
- Client delegation events carry metadata, not task text; the app uses transcripts to build the backend request.
- GPT-Live-1.2 option: `session.delegation.responses.include_input_audio: true` sends the latest caller audio to the backend.

### Voices

- Changelog, Dec 18: "To use one of **ten new** built-in voices… `tanyang` and `bailin` (Mandarin Chinese), `senda` and `lino` (Spanish, Spain), `yaz` and `orkun` (Turkish), `sandeul` (Korean), **`aabha` for Indian English**, `yomna` and `nader` (Egyptian Arabic)."
- The voice table lists 38 voices. **Aabha** (`aabha`): English, Indian, feminine, natural. Default voice: `marin`. Set `audio.output.voice` at startup; changing it needs a new session.
- The @OpenAI post and blog say "**15 new voices in ChatGPT**"; the blog separately says 10 new API voices, 40 total in the API.

### Pricing

- Pricing page: `gpt-live-1.2` active audio **$0.05 / minute**, active audio and video **$0.07 / minute**, standby **$0.02 / minute**. Billed per second. "The $0.07 per minute video rate includes $0.05 for audio and $0.02 for video. The extra $0.02 applies only while the caller shares video." Backend model and tool usage is billed separately.
- Creating a WebRTC session bills 15 seconds of voice during initialization, credited against duration once running.
- `session.usage.updated` reports cumulative `usage.seconds`; `session.closed` has the final usage.

### Access

- WebRTC guide: "You need: A project API key with access to GPT-Live." No waitlist or tier requirement is published for the API. Whether this account's key has access is **unverified** (no live call was made during planning).
- Rate limits guide: ramp-rate guidance mentions "100 concurrent sessions for the Live API".
- ChatGPT availability (Plus/Pro/Business/Enterprise, mobile live video) is a product detail, not an API limit.

## Discrepancies from the pitch

1. **Ephemeral client tokens.** GPT-Live has no documented ephemeral client token flow. The documented browser flow relays the SDP offer through the app server to `POST /v1/live/sessions`. Ephemeral tokens (`/v1/realtime/client_secrets`) belong to the Realtime API. The demo uses the SDP relay; the key still stays server-side.
2. **15 vs 10 voices.** @OpenAI says 15 new voices in ChatGPT. The API got **10** new voices, including Indian English `aabha`. The scout's "10 new voices, including an Indian English one" matches the API.
3. **Pricing detail.** $0.05/min audio and $0.07/min with video are correct, but the extra $0.02 applies only while video is shared, standby is $0.02/min, billing is per second, and backend usage is extra.
4. **Startup-only settings.** Speech eagerness and voice can only change by starting a new session. The UI must say so.
5. **Screen sharing.** Screen sharing is described for ChatGPT on phones; in the API it is a video source via `getDisplayMedia`, or a canvas via `captureStream()`.
6. **Access.** No waitlist or tier is documented, only "a project API key with access to GPT-Live". Unverified for this account.

Nothing essential is missing: the model, WebRTC endpoint, video, eagerness, delegation, voices and pricing all exist. Only the token mechanism differs, and the SDP relay replaces it.

## Honest design

- **Recorded / simulated mode (default, no mic, camera or key):** replays a scripted session: canvas drawing, a transcript, waveform animation, tool-call callouts and a cost estimate. Label it **"simulated session (hand-authored)"** everywhere those items appear, including transcript, waveform and cost. It never says "live". If a real session is later captured with a key, label it "recorded GPT-Live-1.2 session" and keep the raw events.
- **Live mode (opt-in, `OPENAI_API_KEY` set on the server):** real WebRTC session. Label it "live GPT-Live-1.2". If the key is missing or session creation fails, show the error and offer simulated mode; never present the simulation as live.
- **Key handling:** the browser posts its SDP offer to the local Bun server (`POST /api/live/session`); the server adds the session config and calls OpenAI. The key never reaches the browser bundle, logs, error messages or URLs. Check the request origin, limit body size, and redact anything key-like from errors.
- **Cost meter:** "estimated from published pricing". Active seconds × $0.05/min + video-shared seconds × $0.02/min, using `session.usage.updated` seconds when available and a local timer otherwise (say which). Backend model/tool cost shown as "not included" unless computed from reported usage. In simulated mode the meter is labeled simulated.
- Sample content (canvas sketches, transcripts, tool results) is fictional and made for this demo; record "Generated for this demo, CC0" in `fixtures/LICENSES.md`.

## Single-user MVP

In:

- Mode banner: simulated (default) / live; model `gpt-live-1.2`; run command `cd apps/gpt-live-studio && bun install && bun run dev`.
- Video source switcher: sketch/architecture canvas (`canvas.captureStream()`), screen share (`getDisplayMedia`), webcam (`getUserMedia`), plus "Stop sharing". Switching uses `replaceTrack` on the same sender. In simulated mode, switching changes the preview only and is labeled simulated.
- Canvas: draw boxes/arrows/labels for a small architecture sketch; tool-call callouts pinned to canvas elements (e.g. "lookup_service_owner(api-gateway) → platform team").
- Controls: speech eagerness (low/medium/high) and voice (default `marin`, include `aabha`), with a note that changing them starts a new session.
- Live waveform (AnalyserNode on mic and/or remote audio; simulated waveform in simulated mode), transcript from `session.input_transcript.delta` / `session.output_transcript.delta`.
- Backend delegation with Responses mode and one or two local function tools (for example `lookup_component` for the sketched architecture), shown as callouts.
- Session cost meter (estimate).
- One root README Demos row.

Out: SIP, WebSocket transport, Instant Connect, sideband server controls, custom voices, storing sessions, deployment, weakening bunfig.

## Architecture

```
Browser (Vite + React + shadcn)
  ModeBanner  SourceSwitcher  Canvas + Callouts  Controls (eagerness, voice)
  Waveform    Transcript      CostMeter
  live/webrtc.ts     peer connection, sendonly video transceiver, replaceTrack
  live/events.ts     data channel events: transcripts, delegation, usage
  sim/replay.ts      simulated session timeline
        │ POST /api/live/session  { sdp, eagerness, voice }   (SDP offer only)
        ▼
Bun server (server/index.ts)
  reads OPENAI_API_KEY; origin check; body limit
  POST https://api.openai.com/v1/live/sessions { session, transport: { type: "webrtc", sdp } }
  returns { session: { id }, transport: { sdp } }
fixtures/
  simulated-session.json   hand-authored events
  LICENSES.md
```

Use plain `fetch` on the server; no OpenAI SDK needed. If the SDK is used anyway, pin a version at least 3 days old (`openai@7.80.0` was published 19 Dec 2026, 20:06 UTC = 20 Dec 2026, 1:36 AM IST, and clears the gate 22 Dec 2026, 20:06 UTC = 23 Dec 2026, 1:36 AM IST). If a subprocess is spawned (Playwright capture, ffmpeg), kill the **process group** on timeout/cancel and **cancel stream reads** (PR #20).

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn/ui**: one-screen workbench; reuse pins from `apps/raven-trajectory-eval`.
- **Bun.serve**: tiny server for the SDP relay and static dev proxy.
- **Browser WebRTC + Web Audio**: peer connection, `captureStream`, `getDisplayMedia`, `getUserMedia`, AnalyserNode waveform.
- **zod**: validate session requests and events.
- **Playwright** (pinned as in sibling apps): screenshot/mp4 capture with fake media devices if live capture is ever needed; simulated mode otherwise.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` before installing. Prove install and build.
2. Simulated session fixture and replay: canvas, transcript, waveform, callouts, cost, all labeled simulated.
3. Canvas drawing and source switcher previews.
4. Bun SDP relay with key safety, origin check and error mapping.
5. Live WebRTC: mic, video transceiver, source switching with `replaceTrack`, data channel events, delegation function tools.
6. Cost estimate from usage seconds and video-shared time.
7. Tests, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout, the first `bun install && bun test` must pass. **No test may run `bun run build` under the default 5 s timeout** (PR #26 lesson); build in a setup step or give such a test an explicit long timeout.
- Cover: session config (model, eagerness values, voice), cost math (audio vs video seconds, per-second billing), transcript delta grouping, delegation function-call extraction and output shape, simulated labels, missing-key fallback, and that the key never appears in client bundles, responses, logs or URLs.

## Acceptance criteria (cloud agent)

- `cd apps/gpt-live-studio && bun install && bun run dev` works with no key, mic or camera, in simulated mode.
- In a fresh worktree of the PR head, delete `dist/` and `node_modules/`, then run `bun install && bun test` as the first run; repeat at least 3 times; all pass. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch **only** `apps/gpt-live-studio/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`.
- If any vendored or third-party `dist/` is added, un-ignore it in the app `.gitignore` (PR #21). The app's own Vite `dist/` stays ignored.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the workbench in simulated mode: draw on the canvas, switch video sources, change eagerness/voice, play the simulated conversation with waveform, transcript and pinned tool callouts, and show the cost meter. Check extracted frames for black or blank panels.
- Verify from a fresh clone or fresh worktree of the PR head.
- Honest labels: simulated content says "simulated session (hand-authored)"; live says live; cost says "estimated from published pricing"; OpenAI benchmark statements are claims.

## Deferred

Live session with a real key, captured real sessions, sideband controls, Instant Connect, deployment.

## Post notes

Honest framing: simulated session unless a key, mic and camera are used. Verified handles: `@OpenAI` and `@OpenAIDevs` (both verified organizations).
