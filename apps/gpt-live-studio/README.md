# GPT-Live Studio

A live multimodal workbench for **GPT-Live-1.2**. Talk while showing a sketch canvas, a screen share, or the webcam, and switch sources mid-call. Simulated mode is the default and needs no mic, camera, or key.

```bash
cd apps/gpt-live-studio && bun install && bun run dev
```

Open http://127.0.0.1:5173.

The model is `gpt-live-1.2` over WebRTC at `POST https://api.openai.com/v1/live/sessions`. GPT-Live has no ephemeral client tokens. The browser posts its SDP offer to `POST /api/live/session`; the Bun server adds the session config and calls OpenAI with `OPENAI_API_KEY`. The key stays on the server. Plain `fetch` is used. There is no OpenAI SDK.

## Modes

Simulated is the default. The transcript, waveform, tool callouts, and cost meter replay a hand-authored session labeled **simulated session (hand-authored)**. That session was written for this demo. It is not live GPT-Live output.

Live is opt-in and labeled **live GPT-Live-1.2**. Set `OPENAI_API_KEY` on the server. If the key is missing or session creation fails, the studio shows the error and offers simulated mode. It does not present the simulation as live.

## Video

The browser adds a send-only video transceiver before `createOffer()`, with H.264 in the offer. Sources are the sketch canvas (`canvas.captureStream()`), screen share (`getDisplayMedia`), and webcam (`getUserMedia`). Switching uses `sender.replaceTrack`. Sharing start and stop send `session.instructions.append`.

## Controls

Speech eagerness is `low`, `medium`, or `high`. Voice defaults to `marin` and includes `aabha` (Indian English). Changing either starts a new session.

## Cost

The meter is **estimated from published pricing**: $0.05/min active plus $0.02/min while video is shared, billed per second. It uses `session.usage.updated` seconds when available and a local timer otherwise, and says which. Backend model and tool cost is **not included** unless computed from reported usage.

## Samples

The architecture sketch, simulated transcript, and tool results are fictional. Licenses are in `fixtures/LICENSES.md`. Generated for this demo, CC0.
