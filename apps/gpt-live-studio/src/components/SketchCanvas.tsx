import { useEffect, useRef, useState, type PointerEvent } from "react";

import { ARCHITECTURE, calloutAnchor } from "../../shared/tools.ts";
import type { Callout } from "../../shared/simulated.ts";

export type DrawTool = "box" | "arrow" | "label";

type Shape =
  | { kind: "box"; x: number; y: number; w: number; h: number }
  | { kind: "arrow"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "label"; x: number; y: number; text: string };

type SketchCanvasProps = {
  callouts: Callout[];
  tool: DrawTool;
  onCanvas: (canvas: HTMLCanvasElement | null) => void;
};

export function SketchCanvas({ callouts, tool, onCanvas }: SketchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    onCanvas(canvasRef.current);
    return () => onCanvas(null);
  }, [onCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    paint(ctx, canvas, shapes);
  }, [shapes]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const next = point(event);
    drag.current = next;
    if (tool === "label") {
      const text = window.prompt("Label")?.trim();
      if (text) setShapes((current) => [...current, { kind: "label", x: next.x, y: next.y, text }]);
      drag.current = null;
    }
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const end = point(event);
    if (tool === "box") {
      setShapes((current) => [
        ...current,
        { kind: "box", x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) },
      ]);
    } else if (tool === "arrow") {
      setShapes((current) => [...current, { kind: "arrow", x1: start.x, y1: start.y, x2: end.x, y2: end.y }]);
    }
  }

  return (
    <div className="sketch-stage" data-canvas-stage>
      <canvas
        ref={canvasRef}
        width={520}
        height={340}
        className="sketch-canvas"
        data-sketch-canvas
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      />
      {callouts.map((callout) => {
        const anchor = calloutAnchor(callout.pinId);
        if (!anchor) return null;
        return (
          <div
            key={callout.call_id}
            className="callout-pin"
            data-callout={callout.call_id}
            style={{ left: `${(anchor.x / 520) * 100}%`, top: `${(anchor.y / 340) * 100}%` }}
          >
            <strong>{callout.summary}</strong>
            <span>{callout.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function paint(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, shapes: Shape[]) {
  ctx.fillStyle = "#f7f1e4";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#d7cbb6";
  for (let x = 0; x < canvas.width; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (const component of ARCHITECTURE) {
    ctx.fillStyle = "#fffaf1";
    ctx.strokeStyle = "#3d3428";
    ctx.lineWidth = 2;
    ctx.fillRect(component.x, component.y, component.w, component.h);
    ctx.strokeRect(component.x, component.y, component.w, component.h);
    ctx.fillStyle = "#2b241c";
    ctx.font = "600 14px Geist, sans-serif";
    ctx.fillText(component.name, component.x + 10, component.y + 28);
    ctx.font = "12px Geist, sans-serif";
    ctx.fillStyle = "#6a5c4c";
    ctx.fillText(component.id, component.x + 10, component.y + 48);
  }
  ctx.strokeStyle = "#8a5a2b";
  ctx.fillStyle = "#8a5a2b";
  for (const shape of shapes) {
    if (shape.kind === "box") {
      ctx.strokeRect(shape.x, shape.y, shape.w, shape.h);
    } else if (shape.kind === "arrow") {
      ctx.beginPath();
      ctx.moveTo(shape.x1, shape.y1);
      ctx.lineTo(shape.x2, shape.y2);
      ctx.stroke();
    } else {
      ctx.font = "13px Geist, sans-serif";
      ctx.fillText(shape.text, shape.x, shape.y);
    }
  }
}
