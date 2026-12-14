# Nano Banana Layers

Drop in an image. **Nano Banana 3** (`gemini-nano-banana-3`) splits it into layers. Hide, locally tint, or swap each layer, edit SVG text or an app text overlay, then export a transparent PNG or the stacked composite.

```bash
cd apps/nano-banana-layers && bun install && bun run dev
```

Open http://127.0.0.1:5173.

## Modes

Recorded is the default and works with no key. The walkthrough fixtures are labeled **recorded fixture (hand-authored)**. They are drawn for this demo, not captured model output.

Live is opt-in. Set `GEMINI_API_KEY` in `.env` (see `.env.example`). The Bun server reads it. The browser never receives it. If a live call fails, the desk falls back to the recorded fixture and shows a notice.

Local hex tint is a browser blend labeled **local tint**. **Model recolour (live)** is a separate button that sends the layer and the hex to the model. Publisher lines about exact hex codes are labeled **publisher claim**.

Raster text layers can be hidden, tinted, or swapped. Editable text is SVG `<text>` or the **app text overlay**.

## Live request

`@google/genai@3.9.0`, `apiVersion: "v1beta"`, `generateContent`, `responseModalities: ["TEXT", "IMAGE"]`, `thinkingLevel: "HIGH"`, `imageConfig.background: "AUTO"`, source aspect ratio, `imageSize: "2K"`, timeout 300s. Optional SVG uses `imageConfig.task: "SVG_LAYERING"`.
