# Nano Banana Layers: PLAN

Sources (read 2026-12-14, ~10:40 AM IST):

- Model page: https://aistudio.google.com/docs/models/gemini-nano-banana-3 (model code `gemini-nano-banana-3`, Stable, "Latest update December 2026", pricing).
- Image generation guide, Interactions API tab: https://ai.google.dev/gemini-api/docs/image-generation (sections "Native alpha transparency", "Layer decomposition", "Layer compositing tips", "Layered SVG generation").
- Image generation guide, generateContent tab: https://ai.google.dev/gemini-api/docs/generate-content/image-generation (JavaScript `generateContent` layer-decomposition example).
- Changelog: https://ai.google.dev/gemini-api/docs/changelog (entry dated **December 8, 2026**: "Gemini Nano Banana 3 (`gemini-nano-banana-3`) generally available (GA)", paid tier, no Free tier, Interactions API and `generateContent`).
- Pricing: https://ai.google.dev/gemini-api/docs/pricing#gemini-nano-banana-3. Rate limits: https://ai.google.dev/gemini-api/docs/rate-limits#gemini-nano-banana-3.
- Blog: https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/ (Dec 08, 2026). DeepMind: https://deepmind.google/models/nano-banana/nano-banana-3/.
- Google Cloud docs: https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images, https://docs.cloud.google.com/gemini/platform/models/capabilities/svg-layering, https://docs.cloud.google.com/gemini/platform/models/capabilities/gemini-edit-images.
- npm registry for `@google/genai` and `sharp`.

## Goal

Drop in an image, have **Nano Banana 3** split it into layers, then use a layer panel to hide, recolour, or swap each layer and edit text-layer text, then export a transparent PNG or the stacked composite. It must work with **no key** in a clearly labeled **recorded** mode.

## Verified facts

### Model

- Gemini API model ID: **`gemini-nano-banana-3`** (Stable). Inputs: text, image, video. Outputs: image and text. Input limit 131,072 tokens, output limit 65,536.
- GA on **2026-12-08**, **paid tier only, no Free tier**.
- Thinking levels: `minimal`, `medium` (default), `high`. Resolutions: `1K` (default), `2K`, `4K`, `8K`.
- All generated images carry a SynthID watermark (guide).

### Which features are real API capabilities

| Feature | API? | How |
| --- | --- | --- |
| **Layer decomposition** | **Yes, real** | Prompt-driven, no task parameter. "splits an input image into 3 to 6 full-canvas raster PNG layers in a single request". Layer 0 is the inpainted opaque background; Layers 1..N are foreground subjects on full-canvas transparent RGBA PNGs, in back-to-front order. |
| **Transparent RGBA PNG** | **Yes, real** | `imageConfig.background` = `AUTO` / `TRANSPARENT` / `OPAQUE` (generateContent) or `response_format.background` (Interactions). Requires `v1beta`. `TRANSPARENT` + `image/jpeg` returns `400 INVALID_ARGUMENT`. |
| **Layered SVG** | **Yes, real** | `imageConfig.task: "SVG_LAYERING"` (generateContent) or `generation_config.image_config.task: "svg_layering"` (Interactions). Returns `image/svg+xml` with editable text and grouped layers plus a flattened PNG preview. Single-turn only; no tools. Cloud SVG docs: output parts come in the order `[image/svg+xml, image/png]`; embedded raster layers cap at 2K; if the SVG part is missing, only the PNG preview comes back. |
| **SVG from an existing image (I2SVG)** | **Documented on Google Cloud**, not shown with an input image in the Gemini API examples (those are text-to-SVG) | Cloud: "pass a PNG, JPEG, or WebP input image alongside a conversion prompt with imageConfig.task set to `SVG_LAYERING`". Treat as available but unverified on the Developer API until a live call succeeds. |
| **Hex-colour control** | **Prompt-level only**, no dedicated API field | Cloud docs: include HEX codes in the prompt, e.g. "recolor the jacket to #1B4F9C". Blog: "recolor an asset with exact hex codes" (publisher claim). There is no colour parameter, and exactness is not guaranteed. |
| **Editable text layers** | **Only in SVG output** | Layer decomposition "outputs raster PNG images, not editable vector graphics". Raster text layers are pixels. |

### Request and response shape (generateContent, JavaScript)

```js
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });
const response = await ai.models.generateContent({
  model: "gemini-nano-banana-3",
  contents: [
    { inlineData: { mimeType: "image/png", data: imageB64 } },
    { text: "Decompose this image into 4 separate full-canvas registered layers, keeping every element at its EXACT original pixel coordinates and scale (do not re-center, enlarge, or crop any layer): (1) the clean, fully inpainted background ..., (2) ... on a transparent background, ..." },
  ],
  config: {
    responseModalities: ["TEXT", "IMAGE"],
    thinkingConfig: { thinkingLevel: "HIGH" },
    imageConfig: { background: "AUTO", aspectRatio: "3:4", imageSize: "2K" },
  },
});
for (const part of response.candidates[0].content.parts) {
  if (part.thought) continue;
  if (part.inlineData) { /* layer in z-order: layer_0 is background */ }
}
```

- Omit `background` or set `AUTO` for decomposition. `TRANSPARENT` makes Layer 0 transparent too.
- On generateContent, `imageConfig.imageOutputOptions` is documented by the SDK types as "not supported in Gemini API". With the MIME type unset, "Layer 0 returns as an opaque JPEG (`image/jpeg`) while foreground layers return as transparent RGBA PNGs". To force PNG for Layer 0, the docs point to the Interactions API `response_format.mime_type: "image/png"`. Either way the background is opaque, so JPEG is acceptable for Layer 0.
- Match `aspectRatio` to the source. Name each layer explicitly. `HIGH` thinking for dense layouts.
- Multi-layer splits "can take several minutes"; client timeout **300 seconds or higher**.
- Layer 0 is regenerated across the whole frame, so untouched background pixels can shift.
- Docs suggest rendering editable text separately: ask the model to leave text out of foreground layers, and draw text yourself between layers.
- REST: `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent`, header `x-goog-api-key: $GEMINI_API_KEY`.

### Pricing and rate limits (paid tier, Standard)

- Input $1.50 / 1M tokens. Output text and thinking $7.50 / 1M. Image output $30.00 / 1M: **$0.0336 per 1K image, $0.0504 per 2K, $0.113 per 4K, $0.3402 per 8K**. Batch is half.
- Cloud docs: "Each layer is billed as a separate image at its rendered resolution tier." So one 2K decomposition into 4–6 layers is roughly $0.20–$0.30 plus input, before thinking tokens.
- SVG outputs share the standard text and image output rates.
- Rate limits: Free "Not supported". Tier 1: 100 RPM, 500,000 TPM, 1,000 RPD. Tier 2: 1,000 RPM, 1M TPM, 15,000 RPD. Tier 3: 5,000 RPM, 10M TPM, unlimited RPD.

### SDK and age gate (`minimumReleaseAge = 259200`)

| Package | Pin | Published (UTC) | Gate on 14 Dec 2026 |
| --- | --- | --- | --- |
| **`@google/genai@3.9.0`** (latest) | **exact 3.9.0** | 2026-12-10T00:17:09Z (10 Dec 2026, 5:47 AM IST) | clears (~4.2 days old). Apache-2.0. Types include `ImageConfig.background`, `ImageTask.SVG_LAYERING`, `Part.imageMetadata`, `Part.thought`. `engines.node >= 22`. |
| `sharp@0.35.6` (latest) | optional | 2026-11-28T19:02:33Z | clears, Apache-2.0. Only if server-side compositing is needed. |

`@google/genai@3.9.0` tarball integrity: `sha512-IJmV+iCOjuV41C96fj/liWrCoFNH0rb894MP05fHitAfTBOrGGlt3hNSW1wQiTDHwmBDN+XyQzd66eGzFtub2A==`. No vendoring needed.

Reuse the shared Vite/shadcn pins from Qwen4 Screenshot to Issue: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `zod@4.6.7`, `lucide-react@1.69.0` (1.90.0 and 1.91.0 are under 3 days old), `shadcn@4.23.0`.

## Honest design: what is real and what is approximated

- **Real model output (live mode only):** the decomposed raster layers (Layer 0 background plus transparent foreground layers), optional transparent cut-outs, optional layered SVG (text-to-SVG; image-to-SVG if it works on the Developer API), and optional live model recolour by prompting with a hex code.
- **Recorded mode (default, no key):** bundled fixture layers. If nobody has captured real Nano Banana 3 output, the fixtures are **hand-authored** and must be labeled "recorded fixture (hand-authored)", not "model output". If real captured output is available, label it "recorded Nano Banana 3 output" and store the request settings next to it.
- **Client-side, not model:** hide/show, reordering, stacking, compositing and export are browser canvas operations. Label the hex recolour as **"local tint"** when done in the browser (for example a hue/colour blend masked by the layer alpha), and keep it separate from the optional **"model recolour (live)"** button that sends the layer plus a hex prompt to the model.
- **Text editing:** editable only for SVG `<text>` elements from `SVG_LAYERING`, or for a text overlay the app draws itself (labeled "app text overlay"). A raster text layer from decomposition is not text-editable; offer hide, tint, or swap instead.
- **Swap:** replacing a layer with an uploaded image is local. A model swap (edit one layer with a prompt, as in the docs' background-swap example) is live only.
- Publisher claims (blog, DeepMind) such as "exact hex codes" are shown only as claims.

## Single-user MVP

In:

- Drop zone for PNG/JPEG/WebP, plus 1–2 bundled sample images labeled fixtures.
- **Split into layers** button. Recorded by default; Live only when `GEMINI_API_KEY` is set and the user switches to Live.
- Canvas preview that stacks layers in z-order on a checkerboard.
- **Layer panel** (top layer first): visibility toggle, name, thumbnail, **hex colour picker** (local tint), **swap** (upload an image for that layer), text editing for SVG text or app overlay text, reset.
- **Export**: "Transparent PNG" (visible non-background layers stacked, alpha kept) and "Stacked composite" (with background). Optional SVG download when an SVG exists.
- Banner: `cd apps/nano-banana-layers && bun install && bun run dev`; model `gemini-nano-banana-3`; mode **recorded** or live; fixture provenance.
- Key stays on the server (Bun server reads `.env`); never shipped to the browser.
- One root README Demos row.

Out: accounts, storage, Cloud Storage output, batch, 4K/8K, deployment, claiming fixture layers are model output, weakening bunfig.

## Architecture

```
Vite + React + shadcn desk
  DropZone / sample fixtures
  Layer canvas (stack, checkerboard)
  LayerPanel: visible, local tint (hex), swap, text
  Export: transparent PNG | composite | SVG
    ──▶ POST /api/decompose  { mode: recorded|live, image }
       ◀── { mode, provenance, layers: [{ index, name, mime, dataUrl, kind }] }
    ──▶ POST /api/svg        (live, optional) SVG_LAYERING
    ──▶ POST /api/recolor    (live, optional) layer + hex prompt

server/
  env.ts        GEMINI_API_KEY; recorded default
  recorded.ts   fixture layers + provenance label
  gemini.ts     @google/genai@3.9.0, v1beta, timeout >= 300 s
  layers.ts     parse parts, skip thought parts, z-order, names
fixtures/
  <sample>/layer_0.png ... layer_n.png (+ optional layers.svg, meta.json)
```

Compositing and export use the browser canvas. No subprocess is required. If any subprocess is spawned, kill the **process group** and **cancel stream reads** on timeout/cancel (PR #20 lesson).

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn/ui**: one-screen desk.
- **`@google/genai@3.9.0`**: server-side Gemini API calls, live mode only.
- **Canvas 2D**: stacking, local tint, transparent export.
- **zod**: request validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` before installing, pin `@google/genai@3.9.0` and the shared set. Prove install and build.
2. Create fixture layers (background plus 2–4 transparent layers, one text element) and wire recorded decomposition with the provenance label.
3. Canvas stack, layer panel (hide, local tint, swap, text), exports.
4. Live adapters: decompose; optional SVG_LAYERING; optional hex recolour. Fall back to recorded with a visible notice if live fails.
5. Tests, README, media, one root README row.

## Acceptance criteria (cloud agent)

- `cd apps/nano-banana-layers && bun install && bun run dev` works with no key, in recorded mode.
- `bun install` leaves `bun.lock` unchanged; `bun test` and `bun run build` pass. Tests cover: recorded response shape and labels, part parsing that skips `thought` parts and keeps z-order, recorded fallback when live fails, and that the key never appears in client bundles or API responses.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the running desk: load sample, split, hide a layer, local tint with a hex colour, export.
- Touch **only** `apps/nano-banana-layers/` plus **one** new root README Demos row. Because other demos also append rows, branch from the latest main and rebase before opening the PR. Never create a new repo. Open **exactly one PR**.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`. Pin `@google/genai` to `3.9.0` unless a newer release has cleared the gate. Do not bump `lucide-react` past versions that clear it.
- If any vendored or third-party `dist/` is added, un-ignore it in the app `.gitignore` (PR #21). The app's own Vite `dist/` stays ignored.
- Subprocesses, if any: process-group kill and cancelled stream reads (PR #20).
- Verify from a **fresh clone** or fresh worktree of the PR head.
- Honest labels: recorded fixtures say recorded and say whether they are hand-authored; local tint is not called model recolour; raster text is not presented as editable text; publisher claims are labeled claims.

## Deferred

Real captured Nano Banana 3 fixtures, image-to-SVG verification on the Developer API, 4K/8K, Cloud Storage output, batch, deployment.

## Post notes

Honest framing: a layer desk for Nano Banana 3 where recorded fixtures drive the walkthrough unless a paid key is used. Verified handles: `@GoogleDeepMind` (id `4783690002`), `@GeminiApp` (id `1806359170830172162`), `@GoogleAI` (id `33838201`), all verified business. Use at most three.
