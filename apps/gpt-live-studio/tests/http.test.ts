import { expect, test } from "bun:test";
import { join } from "node:path";

import { LIVE_SESSIONS_URL } from "../shared/labels.ts";
import { createApp } from "../server/http.ts";

const ORIGIN = "http://127.0.0.1:5173";
const SECRET = "sk-live-super-secret-key-value";
const SDP = "v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\n";

function post(body: unknown, origin = ORIGIN): Request {
  return new Request("http://127.0.0.1:8787/api/live/session", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

test("missing key returns an error and offers simulated mode", async () => {
  const app = createApp({ env: {} });
  const response = await app.handle(post({ sdp: SDP, eagerness: "medium", voice: "marin" }));
  expect(response.status).toBe(503);
  const payload = (await response.json()) as { error: string; offerSimulated: boolean };
  expect(payload.error).toContain("OPENAI_API_KEY");
  expect(payload.offerSimulated).toBe(true);
  expect(JSON.stringify(payload)).not.toContain("live GPT-Live-1.2");
});

test("origin check and body limit reject bad requests", async () => {
  const app = createApp({ env: { OPENAI_API_KEY: SECRET } });
  const forbidden = await app.handle(post({ sdp: SDP }, "https://evil.example"));
  expect(forbidden.status).toBe(403);

  const huge = await app.handle(
    new Request("http://127.0.0.1:8787/api/live/session", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "content-length": "70000" },
      body: JSON.stringify({ sdp: "x".repeat(70_000) }),
    }),
  );
  expect(huge.status).toBe(413);
});

test("the key never appears in responses, URLs, or error messages", async () => {
  const seen: { url?: string; authorization?: string | null; body?: string } = {};
  const app = createApp({
    env: { OPENAI_API_KEY: SECRET },
    fetchImpl: async (url, init) => {
      seen.url = String(url);
      seen.authorization = new Headers(init?.headers).get("Authorization");
      seen.body = typeof init?.body === "string" ? init.body : "";
      return new Response(JSON.stringify({ error: { message: `bad key ${SECRET}` } }), { status: 401 });
    },
  });
  const response = await app.handle(post({ sdp: SDP, eagerness: "high", voice: "aabha" }));
  const text = await response.text();
  expect(seen.url).toBe(LIVE_SESSIONS_URL);
  expect(seen.url).not.toContain(SECRET);
  expect(seen.body).not.toContain(SECRET);
  expect(seen.authorization).toBe(`Bearer ${SECRET}`);
  expect(text).not.toContain(SECRET);
  expect(response.status).toBe(401);
  const payload = JSON.parse(text) as { offerSimulated: boolean };
  expect(payload.offerSimulated).toBe(true);

  const okApp = createApp({
    env: { OPENAI_API_KEY: SECRET },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { session: { model: string; speech_eagerness: string; audio: { output: { voice: string } } } };
      expect(body.session.model).toBe("gpt-live-1.2");
      expect(body.session.speech_eagerness).toBe("high");
      expect(body.session.audio.output.voice).toBe("aabha");
      return new Response(JSON.stringify({ session: { id: "live_123" }, transport: { type: "webrtc", sdp: "v=0 answer" } }), {
        status: 201,
      });
    },
  });
  const created = await okApp.handle(post({ sdp: SDP, eagerness: "high", voice: "aabha" }));
  expect(created.status).toBe(201);
  expect(await created.text()).not.toContain(SECRET);
});

test("client sources never mention the server key", async () => {
  const root = join(import.meta.dir, "..");
  const glob = new Bun.Glob("src/**/*.{ts,tsx}");
  let blob = "";
  for await (const file of glob.scan({ cwd: root })) {
    blob += await Bun.file(join(root, file)).text();
  }
  expect(blob).not.toContain("OPENAI_API_KEY");
  expect(blob).not.toContain(SECRET);
});
