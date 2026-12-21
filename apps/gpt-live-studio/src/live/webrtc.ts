import { orderCodecsForLive, offerIncludesH264 } from "../../shared/codecs.ts";
import { instructionsAppendEvent, sharingInstruction } from "../../shared/session.ts";
import type { SpeechEagerness, VoiceId } from "../../shared/labels.ts";

export type LiveConnectResult = {
  sessionId: string;
  peer: RTCPeerConnection;
  events: RTCDataChannel;
  video: RTCRtpTransceiver;
  mic: MediaStream;
  remoteAudio: HTMLAudioElement;
};

export async function connectLiveSession(input: {
  eagerness: SpeechEagerness;
  voice: VoiceId;
  onEvent: (event: unknown) => void;
  onRemoteStream: (stream: MediaStream) => void;
}): Promise<LiveConnectResult> {
  const peer = new RTCPeerConnection();
  const remoteAudio = new Audio();
  remoteAudio.autoplay = true;
  peer.addEventListener("track", (event) => {
    const stream = new MediaStream([event.track]);
    remoteAudio.srcObject = stream;
    void remoteAudio.play().catch(() => undefined);
    input.onRemoteStream(stream);
  });

  const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
  for (const track of mic.getAudioTracks()) peer.addTrack(track, mic);

  const video = peer.addTransceiver("video", { direction: "sendonly" });
  preferH264(video);

  const events = peer.createDataChannel("oai-events");
  events.addEventListener("message", ({ data }) => {
    try {
      input.onEvent(JSON.parse(String(data)) as unknown);
    } catch {
      // ignore malformed frames
    }
  });

  const offer = await peer.createOffer();
  await peer.setLocalDescription(offer);
  await waitForIce(peer);
  const sdp = peer.localDescription?.sdp;
  if (!sdp) throw new Error("Missing local SDP offer");
  if (!offerIncludesH264(sdp)) throw new Error("SDP offer is missing H.264 video");

  const response = await fetch("/api/live/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sdp, eagerness: input.eagerness, voice: input.voice }),
  });
  const payload = (await response.json()) as {
    error?: string;
    offerSimulated?: boolean;
    session?: { id?: string };
    transport?: { sdp?: string };
  };
  if (!response.ok || !payload.session?.id || !payload.transport?.sdp) {
    mic.getTracks().forEach((track) => track.stop());
    peer.close();
    const error = new Error(payload.error ?? "Live session creation failed.");
    (error as Error & { offerSimulated?: boolean }).offerSimulated = payload.offerSimulated ?? true;
    throw error;
  }

  await peer.setRemoteDescription({ type: "answer", sdp: payload.transport.sdp });
  return { sessionId: payload.session.id, peer, events, video, mic, remoteAudio };
}

export async function attachVideoTrack(
  video: RTCRtpTransceiver,
  track: MediaStreamTrack | null,
  events: RTCDataChannel | null,
  source: string,
): Promise<void> {
  await video.sender.replaceTrack(track);
  if (events?.readyState === "open") {
    events.send(JSON.stringify(instructionsAppendEvent(sharingInstruction(track !== null, source), crypto.randomUUID())));
  }
}

export async function captureSource(source: "canvas" | "screen" | "webcam", canvas: HTMLCanvasElement | null): Promise<MediaStream> {
  switch (source) {
    case "canvas": {
      if (!canvas) throw new Error("Canvas is not ready.");
      return canvas.captureStream(12);
    }
    case "screen":
      return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    case "webcam":
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    default: {
      const exhaustive: never = source;
      throw new Error(String(exhaustive));
    }
  }
}

function preferH264(video: RTCRtpTransceiver): void {
  const caps = RTCRtpSender.getCapabilities?.("video");
  if (!caps) return;
  try {
    video.setCodecPreferences(orderCodecsForLive(caps.codecs));
  } catch {
    // some browsers reject codec preference changes
  }
}

async function waitForIce(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === "complete") return;
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      peer.removeEventListener("icegatheringstatechange", onState);
      reject(new Error("Timed out while gathering ICE candidates"));
    }, 10_000);
    function onState() {
      if (peer.iceGatheringState !== "complete") return;
      clearTimeout(timeout);
      peer.removeEventListener("icegatheringstatechange", onState);
      resolve();
    }
    peer.addEventListener("icegatheringstatechange", onState);
    onState();
  });
}

export function closeLive(session: LiveConnectResult | null): void {
  if (!session) return;
  session.mic.getTracks().forEach((track) => track.stop());
  session.events.close();
  session.peer.close();
  session.remoteAudio.srcObject = null;
}
