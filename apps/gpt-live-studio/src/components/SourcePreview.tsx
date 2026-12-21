import { useEffect, useRef } from "react";

import type { VideoSource } from "../../shared/labels.ts";

type SourcePreviewProps = {
  source: VideoSource | "off";
  sharing: boolean;
  simulated: boolean;
  liveStream: MediaStream | null;
  canvas: HTMLCanvasElement | null;
};

export function SourcePreview({ source, sharing, simulated, liveStream, canvas }: SourcePreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fakeRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (liveStream) {
      video.srcObject = liveStream;
      void video.play().catch(() => undefined);
      return;
    }
    video.srcObject = null;
  }, [liveStream]);

  useEffect(() => {
    if (!simulated || !sharing || source === "canvas" || source === "off") return;
    const fake = fakeRef.current;
    if (!fake) return;
    const ctx = fake.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const tick = (now: number) => {
      ctx.fillStyle = source === "webcam" ? "#2c3a4a" : "#243028";
      ctx.fillRect(0, 0, fake.width, fake.height);
      ctx.fillStyle = "#f4efe4";
      ctx.font = "16px Geist, sans-serif";
      ctx.fillText(source === "webcam" ? "Simulated webcam preview" : "Simulated screen preview", 16, 36);
      ctx.fillStyle = "#c9a36a";
      ctx.fillRect(16, 56 + Math.sin(now / 300) * 8, 180, 18);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [simulated, sharing, source]);

  useEffect(() => {
    if (source !== "canvas" || !canvas) return;
    const fake = fakeRef.current;
    if (!fake) return;
    const ctx = fake.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const tick = () => {
      ctx.drawImage(canvas, 0, 0, fake.width, fake.height);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [source, canvas]);

  return (
    <div className="preview-wrap" data-preview={source}>
      <div className="pane-kicker" data-preview-label>
        {sharing ? `Sharing ${source}` : "Not sharing"}
        {simulated ? " · simulated preview" : ""}
        {simulated && sharing && source === "webcam" ? " · Simulated webcam preview" : ""}
        {simulated && sharing && source === "screen" ? " · Simulated screen preview" : ""}
      </div>
      {liveStream && !simulated ? (
        <video ref={videoRef} className="preview-video" muted playsInline />
      ) : (
        <canvas ref={fakeRef} width={320} height={180} className="preview-video" />
      )}
    </div>
  );
}
