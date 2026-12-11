# Sculta Part Forge: PLAN

Sources (read 2026-12-11, ~06:00 UTC / 11:30 AM IST):

- Repo: [github.com/wrong-nebula/sculta](https://github.com/wrong-nebula/sculta). GitHub license `GPL-3.0`. `LICENSE` is GNU GPL v3. README License line: `GPL-3.0-or-later`. Created 2026-12-02T18:09:07Z. Last push 2026-12-10T19:12:43Z.
- npm [`sculta-3d`](https://www.npmjs.com/package/sculta-3d), latest **0.4.6**. Tarball `https://registry.npmjs.org/sculta-3d/-/sculta-3d-0.4.6.tgz`, integrity `sha512-RX7CRVzm3YJAaUkHTI7aRFLA+DwK/mBAJDiuO6fm9vUTT/U7Yosb4D7TSc0BLl2ytF/lDrQ+Mni5nTBeM0BETw==`, unpacked and read (`package.json` exports, `lib/index.d.ts`, `docs/how-to/embed-wasm-js.md`, `wasm/sculta.wasm`).
- npm registry `time` for `sculta-3d`, `three`, `@types/three`, `ai`, `@ai-sdk/gateway` (age gate = 3 days = 259200s; checked 2026-12-11).
- Tracker source: [https://x.com/WrongNebula/status/2130342096062353721](https://x.com/WrongNebula/status/2130342096062353721).

## Goal

Describe a part in plain words ("40 mm flange with 6 bolt holes and 2 mm bevel"). The desk turns that into **Sculta-Pipe**, runs it **in the browser via WASM**, and shows the **GLB** in a rotatable **three.js** viewer. The pipe text stays editable. A **Download GLB** button saves the model. **3–4 presets** work with no API key. Optional live natural-language-to-pipe uses the Vercel AI Gateway when `AI_GATEWAY_API_KEY` is set. Default is the deterministic preset/fixture mode.

## Verified facts

### Package, license, versions, age gate

- npm package for the WASM build: **`sculta-3d`**. There is no separate `sculta-wasm` npm package (404). License on npm and in the repo: **GPL-3.0-or-later**.
- Published versions:

  | Version | Published (UTC) | IST | Clears 72h gate? |
  | --- | --- | --- | --- |
  | `0.0.0-stage` | 2026-12-07T13:46:14.439Z | 7 Dec 2026, 7:16:14 PM | yes, since 10 Dec 2026, 7:16:14 PM IST |
  | **`0.4.6`** (latest) | **2026-12-07T13:48:52.458Z** | **7 Dec 2026, 7:18:52 PM** | **yes, since 10 Dec 2026, 7:18:52 PM IST** |

- **Do not vendor.** `sculta-3d@0.4.6` already clears `minimumReleaseAge = 259200`. Pin it exactly. If a later `0.4.7` appears and is younger than 72 hours, stay on `0.4.6`.
- Zero runtime dependencies. `engines.node >= 18`. Bins: `sculta`, `sculta-3d`, `sculta-mcp`, `sculta-3d-mcp`.
- Exports include `"."`, `"./edge"`, `"./workerd"`, `"./sculta.wasm"`, `"./wasm"`, `"./wasm/sculta.wasm"`. Browser entry is `sculta-3d/edge`. WASM asset subpath is `sculta-3d/sculta.wasm` or `sculta-3d/wasm`.

### Size

- README claim: "~1.7 MB native / ~0.8 MB WASM" and "~0.8–0.99 MB WASM". Label that as the README's claim.
- Measured from the official `sculta-3d@0.4.6` tarball: `wasm/sculta.wasm` is **1,303,392 bytes** (~1.24 MiB). gzip of that file is **530,205 bytes**. The GitHub `wasm/sculta.wasm` blob listing was 1,655,784 bytes, which is not the npm artifact. Show the measured npm size if a size is shown, and do not repeat "~0.8 MB" as a measurement.

### Install and run

```bash
npm install sculta-3d
npx -y sculta-3d eval --strict --out part.glb script.sculta
npx -y -p sculta-3d sculta-mcp
```

Browser:

```js
import { loadSculta } from "sculta-3d/edge";
const engine = await loadSculta(fetch("/sculta.wasm"));
const session = engine.createSession();
session.eval(code, { strict: true });
const glb = session.exportBytes("glb");
session.free();
```

JS API used by the demo: `loadSculta`, `ScultaSession.eval`, `exportBytes("glb")`, `evalPipe`, `exportMesh`. `eval` returns `ScultaObservation` (`ok`, `elapsed_ms`, parts, warnings, text). Export formats include `glb`.

### Language

- Default unit is meters unless `units("mm")` (or `--unit` / `{ unit }`) is set. The flange example should start with `units("mm")`.
- Pipe stages use `|`. Relevant ops from the language reference: `cut`, `bevel(edges, w, segs=1)`, `radial(n, r=, axis=z)` / `pattern_radial(n, r=, axis=z)`, `cyl`, `box`.
- README benchmark numbers (cold start, tokens, pass rate, footprint) are **the project's claims**, not this desk's results. Do not present them as measured here.

### License note

GPL-3.0-or-later. Ship the package `LICENSE` (or a copy) and credit wrong-nebula/sculta. Do not relicense the engine. Bundling the WASM into a distributed app can make the combined work subject to GPL; keep the notice and do not claim the demo is MIT. This is a distribution caution, not a reason to skip the dependency.

## Natural language to pipe

Sculta evaluates pipe text. It does not turn English into pipe by itself. So:

- **Default, no key:** presets and a small deterministic matcher for the preset phrases (and close edits of them). Unknown free text says it needs a preset or Live, and does not invent geometry.
- **Optional Live:** `AI_GATEWAY_API_KEY` + AI SDK, asking the model to emit only Sculta-Pipe. Then the browser WASM evaluates it. If the model output fails `strict` eval, show the engine error and keep the text editable.
- Pin **`ai@7.1.1`** (published 2026-12-04T22:06:38.110Z, cleared 8 Dec 2026, 3:36 AM IST) and its exact companion **`@ai-sdk/gateway@4.0.163`** (published 2026-12-04T22:06:10.863Z, cleared 8 Dec 2026, 3:36 AM IST). `ai@7.1.1` depends on `@ai-sdk/gateway@4.0.163`.
- Do **not** use `ai@7.1.2` (too new until 12 Dec 2026, 1:30 AM IST), `7.1.3` (until 12 Dec 2026, 6:13 AM IST), `7.1.4` latest (until 13 Dec 2026, 12:31 AM IST), or `@ai-sdk/gateway@4.0.164+`.

## Age-compliant pins

| Package | Pin | Notes |
| --- | --- | --- |
| **`sculta-3d@0.4.6`** | exact | clears the gate; registry dependency, not vendored |
| **`three@0.187.0`** | exact | published 2026-10-30T08:09:24.504Z; latest; MIT; clears |
| **`@types/three@0.187.0`** | exact | published 2026-10-30T18:05:26.397Z; clears |
| **`ai@7.1.1`** | exact | optional live NL step |
| **`@ai-sdk/gateway@4.0.163`** | exact | companion of `ai@7.1.1` |

Reuse the shared Vite/shadcn set: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `typescript@5.8.3`, `tailwindcss@4.3.4`, `zod@4.6.7`, `lucide-react@1.69.0` (not 1.85.0+), `shadcn@4.23.0`.

Vite must serve `sculta.wasm` to the browser (copy from `node_modules/sculta-3d/wasm/sculta.wasm` into `public/` at dev/build, or import the wasm URL). If a copied `public/*.wasm` is committed, that is fine. If any folder named `dist` is vendored, un-ignore it in the app `.gitignore`.

## Single-user MVP

In:

- Text box for a plain-English part description.
- 3–4 presets, including **"40 mm flange with 6 bolt holes and 2 mm bevel"**, plus two or three other small parts (for example a bracket, a spacer, a simple enclosure). Each preset stores hand-checked Sculta-Pipe that actually evaluates.
- Generated or preset **Sculta-Pipe** in an editable editor. **Run** re-evaluates the edited pipe in browser WASM and refreshes the viewer.
- Rotatable three.js viewer (`GLTFLoader` + orbit controls) of the exported GLB.
- **Download GLB**.
- Show engine observation briefly (`ok`, watertight if present, elapsed_ms labeled as engine time).
- Mode banner: preset/fixture vs optional Live; `sculta-3d@0.4.6`; GPL-3.0-or-later; no key required for presets.
- `cd apps/sculta-part-forge && bun install && bun run dev`.
- One README Demos row. Screenshot and mp4 (h264/yuv420p) of preset → pipe → rotate viewer → edit pipe → download.

Out: MCP server as a required path, native Rust build, claiming README benchmark numbers, LLM required for the default path, weakening bunfig, deployment.

## Architecture

```
Vite + React + shadcn desk
  Description + presets
  Editable Sculta-Pipe
  three.js GLB viewer + Download GLB
    ──▶ browser: loadSculta(fetch(wasm)) → session.eval → exportBytes("glb")
    ──▶ optional POST /api/pipe  (Live only, AI Gateway) → pipe text

server/ (only for optional Live)
  gateway.ts   ai@7.1.1, AI_GATEWAY_API_KEY
presets/       description → checked pipe
LICENSE-sculta copy of GPL text + credit
```

The modeling engine runs in the browser. No subprocess is required. If the build copies wasm with a subprocess, kill the process group on timeout and cancel stream reads (PR #20).

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn**: desk.
- **`sculta-3d@0.4.6`**: browser WASM eval and GLB export.
- **`three@0.187.0`**: rotatable GLB viewer.
- **`ai@7.1.1` + `@ai-sdk/gateway@4.0.163`**: optional live NL-to-pipe only.

## Tasks (vertical slices)

1. Scaffold, write `bunfig.toml` before install, pin `sculta-3d@0.4.6`, `three@0.187.0`, `@types/three@0.187.0`, and optional AI SDK pins. Prove install and build. Serve the wasm file.
2. Write 3–4 presets and verify each pipe with the real WASM engine (`strict: true`) and a GLB export. Include the 40 mm flange with 6 bolt holes and 2 mm bevel, with `units("mm")`.
3. Viewer, editable pipe, re-run, download.
4. Deterministic description matching for presets. Optional Live Gateway path, off by default.
5. Banner, license notice, media, one README row.

## Acceptance criteria (cloud agent)

- `cd apps/sculta-part-forge && bun install && bun run dev` works with no API key.
- `bun install`, `bun test`, and `bun run build` pass. Lockfile stays clean.
- Touch **only** `apps/sculta-part-forge/` plus **one** root README Demos row. Never create a new repo. Open **exactly one PR**.
- PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** of the running desk: a preset, editable pipe, rotatable GLB, download.
- Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not vendor `sculta-3d` unless a future install is blocked by the gate. Do not bump AI SDK past the pins above until newer versions clear the gate.
- If vendored or third-party `dist/` folders exist, make sure `.gitignore` does not drop them (PR #21). App Vite `dist/` stays ignored.
- Any subprocess: process-group kill and cancelled stream reads (PR #20). Tests must not hang.
- Verify from a **fresh clone** or fresh worktree of the PR head.
- Honest framing: presets are fixtures; README size and benchmark figures are claims; GPL notice included; Live is optional.

## Deferred

MCP UI, native CLI, STEP/3MF export, free-form NL without a model beyond preset matching, newer AI SDK releases until they clear the gate, deployment.

## Post notes

Honest framing: a browser desk that turns a plain-English part description into Sculta-Pipe and shows the GLB. Preset mode needs no key. Credit Sculta, GPL-3.0-or-later. Verified handle: `@WrongNebula` (id `1253995654113787904`, blue). No separate verified Sculta org account was found.
