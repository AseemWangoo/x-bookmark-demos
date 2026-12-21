import { expect, test } from "bun:test";

import { MODEL_ID } from "../shared/labels.ts";
import { buildLiveCreateBody, buildLiveSession } from "../shared/session.ts";
import { offerIncludesH264, orderCodecsForLive } from "../shared/codecs.ts";

test("session config pins gpt-live-1.2, eagerness, voice, and local tools", () => {
  const session = buildLiveSession({ eagerness: "high", voice: "aabha" });
  expect(session.model).toBe(MODEL_ID);
  expect(session.model).toBe("gpt-live-1.2");
  expect(session.speech_eagerness).toBe("high");
  expect(session.audio.output.voice).toBe("aabha");
  expect(session.delegation.type).toBe("responses");
  expect(session.delegation.responses.tools.map((tool) => tool.name)).toEqual([
    "lookup_component",
    "lookup_service_owner",
  ]);
  const body = buildLiveCreateBody({
    sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\n",
    eagerness: "low",
    voice: "marin",
  });
  expect(body.transport.type).toBe("webrtc");
  expect(body.session.speech_eagerness).toBe("low");
  expect(body.session.audio.output.voice).toBe("marin");
});

test("H.264 is preferred and detected in the offer", () => {
  const ordered = orderCodecsForLive([
    { mimeType: "video/VP8" },
    { mimeType: "video/H264" },
    { mimeType: "video/VP9" },
  ]);
  expect(ordered[0]?.mimeType).toBe("video/H264");
  expect(offerIncludesH264("m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000")).toBe(true);
  expect(offerIncludesH264("m=audio 9 UDP/TLS/RTP/SAVPF 111")).toBe(false);
});
