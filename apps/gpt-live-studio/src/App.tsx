import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { estimateCost, formatUsd } from "../shared/cost.ts";
import {
  COST_LABEL,
  DEFAULT_EAGERNESS,
  DEFAULT_VOICE,
  LIVE_LABEL,
  MODEL_ID,
  RUN_COMMAND,
  SIMULATED_LABEL,
  SPEECH_EAGERNESS,
  VOICES,
  type SpeechEagerness,
  type VideoSource,
  type VoiceId,
} from "../shared/labels.ts";
import { presentStudio, type StudioPhase } from "../shared/studio.ts";
import { replayAt, simulatedFixture } from "../shared/simulated.ts";
import { speakerLabel } from "../shared/transcript.ts";
import { SketchCanvas, type DrawTool } from "./components/SketchCanvas.tsx";
import { SourcePreview } from "./components/SourcePreview.tsx";
import { Waveform } from "./components/Waveform.tsx";
import { Badge } from "./components/ui/badge.tsx";
import { Button } from "./components/ui/button.tsx";
import { Label } from "./components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select.tsx";
import { applyLiveEvent, emptyLiveState, type LiveEventState } from "./live/events.ts";
import { attachVideoTrack, captureSource, closeLive, connectLiveSession, type LiveConnectResult } from "./live/webrtc.ts";

type StatusPayload = {
  keyConfigured: boolean;
  defaultMode: "simulated";
};

export default function App() {
  const [phase, setPhase] = useState<StudioPhase>("simulated");
  const [eagerness, setEagerness] = useState<SpeechEagerness>(DEFAULT_EAGERNESS);
  const [voice, setVoice] = useState<VoiceId>(DEFAULT_VOICE);
  const [source, setSource] = useState<VideoSource>("canvas");
  const [sharing, setSharing] = useState(true);
  const [tool, setTool] = useState<DrawTool>("box");
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [elapsedMs, setElapsedMs] = useState(simulatedFixture().durationMs);
  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState<LiveEventState>(emptyLiveState);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const playFromRef = useRef(0);
  const sessionRef = useRef<LiveConnectResult | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const videoMsRef = useRef(0);
  const shareStartedRef = useRef<number | null>(Date.now());
  const [now, setNow] = useState(Date.now());

  const onCanvas = useCallback((node: HTMLCanvasElement | null) => {
    setCanvas(node);
  }, []);

  useEffect(() => {
    void fetch("/api/status")
      .then((response) => response.json() as Promise<StatusPayload>)
      .then((payload) => setKeyConfigured(payload.keyConfigured))
      .catch(() => setKeyConfigured(false));
  }, []);

  useEffect(() => {
    if (!playing) return;
    const started = performance.now() - playFromRef.current;
    let raf = 0;
    const tick = (time: number) => {
      const next = Math.min(simulatedFixture().durationMs, time - started);
      setElapsedMs(next);
      if (next >= simulatedFixture().durationMs) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const sim = useMemo(() => replayAt(elapsedMs), [elapsedMs]);
  const view = presentStudio({ phase, liveError });
  const simulated = !view.liveSessionActive;
  const label = view.label;

  const liveLocalSeconds =
    view.showLiveCostTimer && startedAtRef.current ? (now - startedAtRef.current) / 1000 : 0;
  const liveVideoSeconds = view.showLiveCostTimer
    ? (videoMsRef.current + (shareStartedRef.current && sharing ? now - shareStartedRef.current : 0)) / 1000
    : 0;
  const liveCost = estimateCost({
    usageSeconds: live.usageSeconds,
    localSeconds: liveLocalSeconds,
    videoSharedSeconds: liveVideoSeconds,
    simulated: false,
  });

  const turns = simulated ? sim.turns : live.turns;
  const callouts = simulated ? sim.callouts : live.callouts;
  const cost = simulated ? sim.cost : liveCost;
  const waveSamples = simulated ? sim.waveform : [];

  async function startLive() {
    setLiveError(null);
    setPhase("connecting");
    try {
      const session = await connectLiveSession({
        eagerness,
        voice,
        onEvent: (event) => {
          setLive((current) => {
            const next = applyLiveEvent(current, event);
            for (const reply of next.pendingReplies) {
              sessionRef.current?.events.send(JSON.stringify(reply));
            }
            return next;
          });
        },
        onRemoteStream: (stream) => attachAnalyser(stream),
      });
      sessionRef.current = session;
      startedAtRef.current = Date.now();
      videoMsRef.current = 0;
      shareStartedRef.current = sharing ? Date.now() : null;
      setPhase("live");
      attachAnalyser(session.mic);
      if (sharing) await shareLive(source, session);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Live session creation failed.";
      closeLive(sessionRef.current);
      sessionRef.current = null;
      startedAtRef.current = null;
      videoMsRef.current = 0;
      setAnalyser(null);
      setLive(emptyLiveState());
      setLiveStream(null);
      setPhase("simulated");
      setLiveError(message);
    }
  }

  function attachAnalyser(stream: MediaStream) {
    const ctx = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = ctx;
    const node = ctx.createAnalyser();
    node.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(node);
    setAnalyser(node);
  }

  async function shareLive(nextSource: VideoSource, session = sessionRef.current) {
    if (!session) return;
    videoTrackRef.current?.stop();
    const stream = await captureSource(nextSource, canvas);
    const [track] = stream.getVideoTracks();
    if (!track) return;
    videoTrackRef.current = track;
    setLiveStream(stream);
    track.addEventListener("ended", () => {
      void stopSharing();
    });
    await attachVideoTrack(session.video, track, session.events, nextSource);
    shareStartedRef.current = Date.now();
    setSharing(true);
  }

  async function stopSharing() {
    if (sharing && shareStartedRef.current) {
      videoMsRef.current += Date.now() - shareStartedRef.current;
    }
    shareStartedRef.current = null;
    videoTrackRef.current?.stop();
    videoTrackRef.current = null;
    setLiveStream(null);
    setSharing(false);
    if (sessionRef.current) {
      await attachVideoTrack(sessionRef.current.video, null, sessionRef.current.events, source);
    }
  }

  async function switchSource(next: VideoSource) {
    setSource(next);
    if (phase === "live" && sessionRef.current && sharing) {
      await shareLive(next);
    } else {
      setSharing(true);
    }
  }

  function playSimulated() {
    closeLive(sessionRef.current);
    sessionRef.current = null;
    startedAtRef.current = null;
    setAnalyser(null);
    setLive(emptyLiveState());
    setPhase("simulated");
    setLiveError(null);
    playFromRef.current = 0;
    setElapsedMs(0);
    setPlaying(true);
  }

  function changeEagerness(value: string) {
    if (value === "low" || value === "medium" || value === "high") setEagerness(value);
  }

  function changeVoice(value: string) {
    if (value === "marin" || value === "aabha") setVoice(value);
  }

  async function endLive() {
    sessionRef.current?.events.send(JSON.stringify({ type: "session.close" }));
    closeLive(sessionRef.current);
    sessionRef.current = null;
    setAnalyser(null);
    startedAtRef.current = null;
    setPhase("simulated");
  }

  return (
    <div className="studio" data-mode={view.mode} data-phase={phase}>
      <header className="studio-header">
        <div>
          <div className="studio-kicker">GPT-Live Studio</div>
          <h1>Talk while you show the sketch</h1>
          <p className="studio-command">{RUN_COMMAND}</p>
        </div>
        <div className="header-meta">
          <Badge data-mode-label>{label}</Badge>
          <span className="mono">{MODEL_ID}</span>
          <div className="mode-switch" role="tablist">
            <Button
              type="button"
              size="sm"
              variant={view.mode === "simulated" ? "default" : "ghost"}
              aria-selected={view.mode === "simulated"}
              onClick={() => {
                setPhase("simulated");
                setLiveError(null);
              }}
            >
              Simulated
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view.mode === "live" ? "default" : "ghost"}
              disabled={phase === "connecting"}
              onClick={() => void startLive()}
            >
              {phase === "connecting" ? "Connecting" : "Live"}
            </Button>
          </div>
        </div>
      </header>

      {liveError ? (
        <div className="error-banner" data-live-error>
          <p>{liveError}</p>
          <Button type="button" size="sm" onClick={playSimulated}>
            Use simulated mode
          </Button>
        </div>
      ) : null}

      <main className="studio-body">
        <section className="pane">
          <div className="pane-head">
            <h2>Architecture canvas</h2>
            <div className="tool-row">
              {(["box", "arrow", "label"] as const).map((item) => (
                <Button key={item} type="button" size="sm" variant={tool === item ? "default" : "outline"} onClick={() => setTool(item)}>
                  {item}
                </Button>
              ))}
            </div>
          </div>
          <div className="source-row">
            <Button type="button" size="sm" variant={source === "canvas" ? "default" : "outline"} onClick={() => void switchSource("canvas")}>
              Canvas
            </Button>
            <Button type="button" size="sm" variant={source === "screen" ? "default" : "outline"} onClick={() => void switchSource("screen")}>
              Screen
            </Button>
            <Button type="button" size="sm" variant={source === "webcam" ? "default" : "outline"} onClick={() => void switchSource("webcam")}>
              Webcam
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void stopSharing()}>
              Stop sharing
            </Button>
          </div>
          <SketchCanvas callouts={callouts} tool={tool} onCanvas={onCanvas} />
          {source !== "canvas" || !sharing ? (
            <SourcePreview
              source={sharing ? source : "off"}
              sharing={sharing}
              simulated={simulated}
              liveStream={liveStream}
              canvas={canvas}
            />
          ) : (
            <p className="muted" data-preview="canvas">
              Sharing canvas · simulated preview
            </p>
          )}
        </section>

        <section className="pane pane-fill">
          <Waveform
            samples={waveSamples}
            analyser={simulated ? null : analyser}
            label={simulated ? `Waveform · ${SIMULATED_LABEL}` : `Waveform · ${LIVE_LABEL}`}
          />
          <div className="transcript" data-transcript>
            <div className="pane-kicker">Transcript · {label}</div>
            {turns.length === 0 ? <p className="muted">No speech yet.</p> : null}
            {turns.map((turn) => (
              <article key={turn.id} className={`turn turn-${turn.speaker}`}>
                <header>{speakerLabel(turn.speaker)}</header>
                <p>{turn.text}</p>
              </article>
            ))}
          </div>
          <div className="callout-list" data-callouts>
            <div className="pane-kicker">Tool callouts · {label}</div>
            {callouts.map((callout) => (
              <div key={callout.call_id} className="callout-row">
                {callout.summary}
                <span>{callout.label}</span>
              </div>
            ))}
          </div>
        </section>

        <aside className="pane">
          <h2>Session controls</h2>
          <p className="muted">Changing speech eagerness or voice starts a new session.</p>
          <div className="field">
            <Label>Speech eagerness</Label>
            <Select value={eagerness} onValueChange={changeEagerness}>
              <SelectTrigger data-eagerness>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPEECH_EAGERNESS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="field">
            <Label>Voice</Label>
            <Select value={voice} onValueChange={changeVoice}>
              <SelectTrigger data-voice>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VOICES.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="muted">
            Selected {eagerness} / {voice}. Server key {keyConfigured ? "configured" : "missing"}.
          </p>
          {view.showEndLive ? (
            <Button type="button" variant="outline" onClick={() => void endLive()}>
              End live session
            </Button>
          ) : (
            <Button type="button" onClick={playSimulated} data-play-sim>
              Play simulated conversation
            </Button>
          )}

          <div className="cost-meter" data-cost>
            <div className="pane-kicker">Session cost · {cost.pricingLabel}</div>
            {cost.simulatedLabel ? (
              <Badge variant="secondary">{cost.simulatedLabel}</Badge>
            ) : view.liveSessionActive ? (
              <Badge>{LIVE_LABEL}</Badge>
            ) : (
              <Badge variant="secondary">{SIMULATED_LABEL}</Badge>
            )}
            <p className="cost-total">{formatUsd(cost.totalUsd)}</p>
            <p>
              {cost.activeSeconds.toFixed(1)}s active · {cost.videoSharedSeconds.toFixed(1)}s video
            </p>
            <p className="muted">{cost.sourceNote}</p>
            <p>
              Backend model/tools: {cost.backendLabel}
            </p>
            <p className="muted">{COST_LABEL}. $0.05/min active plus $0.02/min while video is shared.</p>
          </div>
        </aside>
      </main>
    </div>
  );
}
