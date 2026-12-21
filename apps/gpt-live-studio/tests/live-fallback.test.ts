import { expect, test } from "bun:test";

import { LIVE_LABEL, SIMULATED_LABEL } from "../shared/labels.ts";
import { afterLiveFailure, afterLiveStarted, presentStudio } from "../shared/studio.ts";
import { createApp } from "../server/http.ts";

const ORIGIN = "http://127.0.0.1:5173";
const SDP =
  "v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\n";

function post(): Request {
  return new Request("http://127.0.0.1:8787/api/live/session", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ sdp: SDP, eagerness: "medium", voice: "marin" }),
  });
}

function expectSimulatedFailure(view: ReturnType<typeof afterLiveFailure>, error: string) {
  expect(view.phase).toBe("simulated");
  expect(view.mode).toBe("simulated");
  expect(view.label).toBe(SIMULATED_LABEL);
  expect(view.label).not.toBe(LIVE_LABEL);
  expect(view.liveSessionActive).toBe(false);
  expect(view.showLiveCostTimer).toBe(false);
  expect(view.showEndLive).toBe(false);
  expect(view.error).toBe(error);
  expect(view.offerSimulated).toBe(true);
  expect(JSON.stringify(view)).not.toContain(LIVE_LABEL);
}

test("missing key keeps the studio simulated and offers simulated mode", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(post());
  expect(response.status).toBe(503);
  const payload = (await response.json()) as { error: string; offerSimulated: boolean };
  expect(payload.error).toBe("OPENAI_API_KEY is not set on the server.");
  expect(payload.offerSimulated).toBe(true);
  expectSimulatedFailure(afterLiveFailure(payload.error), payload.error);
});

test("a 401 live failure keeps the studio simulated and does not start the live cost timer", async () => {
  const app = createApp({
    env: { OPENAI_API_KEY: "sk-fake-not-a-real-key" },
    fetchImpl: async () => new Response(JSON.stringify({ error: { message: "invalid api key" } }), { status: 401 }),
  });
  const response = await app.handle(post());
  expect(response.status).toBe(401);
  const payload = (await response.json()) as { error: string; offerSimulated: boolean };
  expect(payload.error).toBe("Live session creation failed (401).");
  expect(payload.offerSimulated).toBe(true);
  expectSimulatedFailure(afterLiveFailure(payload.error), payload.error);
});

test("connecting does not label the studio live before a session starts", () => {
  const connecting = presentStudio({ phase: "connecting", liveError: null });
  expect(connecting.label).toBe(SIMULATED_LABEL);
  expect(connecting.liveSessionActive).toBe(false);
  expect(connecting.showLiveCostTimer).toBe(false);
  expect(connecting.showEndLive).toBe(false);
  const live = afterLiveStarted();
  expect(live.label).toBe(LIVE_LABEL);
  expect(live.showLiveCostTimer).toBe(true);
  expect(live.showEndLive).toBe(true);
});
