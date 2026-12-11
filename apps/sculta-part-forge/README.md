# Sculta Part Forge

A browser desk that turns a plain-English part description into [Sculta-Pipe](https://github.com/wrong-nebula/sculta) and shows the GLB. Preset mode needs no API key.

The geometry engine is [sculta-3d@0.4.6](https://www.npmjs.com/package/sculta-3d) by [wrong-nebula/sculta](https://github.com/wrong-nebula/sculta). Sculta is **GPL-3.0-or-later**. The license text is `LICENSE-sculta`. This desk distributes that WASM engine, so the combined work stays under that license.

```bash
cd apps/sculta-part-forge && bun install && bun run dev
```

Open http://127.0.0.1:5173. Pick a preset, edit the pipe, press Run, drag the model, download the GLB.

## What you can do

Four checked pipes ship with the desk: a 40 mm flange with 6 bolt holes and a 2 mm bevel, an L-bracket, a brass spacer, and an open-top enclosure. Each script starts with `units("mm")`. A small matcher accepts those phrases and close edits. Anything else asks you to pick a preset or switch to Live. It does not invent geometry.

Run re-evaluates the editor text in the browser (`loadSculta` from `sculta-3d/edge`, `session.eval` with `strict: true`, `session.exportBytes("glb")`) and refreshes the three.js viewer.

## Live (optional)

Set `AI_GATEWAY_API_KEY`. The server calls the Vercel AI Gateway with `ai@7.1.1` and `@ai-sdk/gateway@4.0.163` and returns pipe text. The browser still evaluates it. If strict eval fails, the engine error stays on screen and the pipe stays editable. Override the model with `AI_GATEWAY_MODEL` (default `openai/gpt-6-astra`).

## Size and speed

Measured from the official `sculta-3d@0.4.6` npm tarball while building this desk: `wasm/sculta.wasm` is 1,303,392 bytes. gzip of that file is 530,205 bytes.

These figures are the Sculta project's claims, not measurements from this desk:

- ~1.7 MB native / ~0.8 MB WASM, and ~0.8–0.99 MB WASM
- Cold-start eval + GLB export of 15.3 ms on their 8-model suite
- The completion-token and pass-rate tables in the Sculta README
