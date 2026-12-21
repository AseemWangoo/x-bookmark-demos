import { useEffect, useRef } from "react";

type WaveformProps = {
  samples: number[];
  label: string;
  analyser: AnalyserNode | null;
};

export function Waveform({ samples, label, analyser }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let raf = 0;
    const data = analyser ? new Uint8Array(analyser.fftSize) : null;

    const draw = () => {
      frame += 1;
      const width = canvas.width;
      const height = canvas.height;
      ctx.fillStyle = "#f4efe4";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "#3d3428";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        for (let i = 0; i < data.length; i += 1) {
          const x = (i / (data.length - 1)) * width;
          const y = ((data[i] ?? 128) / 255) * height;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        const bars = samples.length || 24;
        for (let i = 0; i < bars; i += 1) {
          const sample = samples[i] ?? 0.12 + 0.08 * Math.sin(frame / 8 + i);
          const x = (i + 0.5) * (width / bars);
          const amp = sample * (height * 0.42);
          ctx.moveTo(x, height / 2 - amp);
          ctx.lineTo(x, height / 2 + amp);
        }
      }
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [analyser, samples]);

  return (
    <div className="wave-wrap" data-waveform>
      <div className="pane-kicker">{label}</div>
      <canvas ref={canvasRef} width={640} height={88} className="wave-canvas" />
    </div>
  );
}
