# Bleed Agent Canvas: PLAN

Sources (read 2026-12-30, ~10:30 AM IST):

- Launch post: https://x.com/ryanvogel/status/2137917281040560405. Original: https://x.com/ryanvogel/status/2137905928234029294. Author @ryanvogel.
- Repo: https://github.com/R44VC0RP/bleed at `cf60442` (29 Dec 2026, 23:42 -05:00 = 30 Dec 2026, 10:12 AM IST), MIT, Copyright (c) 2026 Ryan Vogel. Read `README.md`, `skills/bleed-design/SKILL.md`, `apps/server/cli*.blood`, `LICENSE`. Created 29 Dec 2026, 14:47 UTC (8:17 PM IST); 264 stars when checked.
- Site https://bleed.build, agent docs https://bleed.build/llms.txt and https://bleed.build/llms-full.txt.
- GitHub releases v0.1.0-alpha.1 … v0.1.0-alpha.6 (all prereleases), with `SHA256SUMS.txt`.
- npm registry searched 30 Dec 2026 for Bleed packages.

## Goal

A one-screen app where the user types a one-line brief (for example "pricing page for a coffee subscription"), an OpenAI agent drives **Bleed's local MCP server** (`bleed mcp`, stdio) to build an editable `.bleed` design, and the app shows **each MCP tool call as it happens**, **Bleed's PNG render** of the result, and a **live preview of Bleed's HTML export** next to the HTML and React code. Live runs need `OPENAI_API_KEY`. Without a key the app replays a clearly labeled fixture. It starts with `bun install && bun run dev`.

## Verified facts (measured on this box, 30 Dec 2026)

### Linux release binary

- Latest release **v0.1.0-alpha.6**, published **2026-12-30T02:31:25Z (8:01 AM IST)**, tag commit `1659da7`. Asset `Bleed-linux-x86_64.tar.gz`, 34,866,555 bytes, **sha256 `db16e6a20adb6e272614722b7e101716f45dc2e43bd1995705f8968ff261b3ac`** (matches the release `SHA256SUMS.txt` and the GitHub asset digest).
- Earlier Linux assets, for reference: alpha.5 2026-12-30T01:18:37Z `5ef3fbc7…cfe4`; alpha.4 00:26:33Z `d54c75a4…21b7`; alpha.3 2026-12-29T23:09:19Z `6fe55205…3d63`; alpha.2 21:39:58Z `494807aa…dabeb`; alpha.1 20:08:08Z `8b49bc51…e883`.
- The tarball is an AppDir. `usr/bin/bleed` is the CLI: ELF 64-bit x86-64, dynamically linked only to libm/libc, 13,741,984 bytes, sha256 `e97d303035765cd71023b077f805c118a13d916f27b6b1f3ffaa3c5ee749ba27`. `usr/bin/bleed-desktop` (33.5 MB) is the GUI and is not needed. Extracted AppDir is about 70 MB. The bundled `LICENSE` is MIT.
- **It runs headless on this Linux x86-64 VM** (Debian 13, glibc 2.41). `bleed --help` prints `bleed 0.1.0 — pure-Blood HTTP/WS/MCP server & headless CLI`. It worked without setting `BLEED_ASSETS_DIR`.
- CLI commands confirmed: `bleed new <path> --sample showcase`, `bleed --file x.bleed inspect`, `bleed --file x.bleed exec <cmd> [json]`, `bleed --file x.bleed render [--node id] [--renderer auto|browser|cpu] -o out.png`, `bleed mcp [--renderer …] [--projects-dir …]`.

### Local `bleed mcp` without a browser

- `bleed mcp` speaks newline-delimited JSON-RPC on stdio. `initialize` returned `serverInfo {name: "bleed", version: "0.1.0"}` and instructions that start with `project_create`, `project_open`, or `project_connect`.
- `tools/list` returned **90 tools: 7 project tools + 83 document tools** (counted here). `exec doc.info` → `agent.commands` returned **319 RPC commands** (counted here).
- Project tools: `project_create`, `project_open`, `project_list`, `project_connect`, `project_share`, `project_status`, `project_disconnect`.
- Document tools useful for this demo: `doc_info`, `tree_get`, `node_create_tree`, `node_create`, `node_update`, `text_set`, `text_style`, `layout_set`, `style_set_fill`, `batch_run`, `lint_check`, `lint_fix`, `render_png`, `export_code`, `export_svg`, `export_bleed`, `exec`, `agent_schema`, `list_commands`.
- `project_create {name, path}` created a local file (`mode: "local_file"`) under `--projects-dir` (the directory must exist; otherwise the file landed in the process cwd). No browser, no network, no `bdp_` code is needed for local files.
- `node_create_tree` built a 26-node pricing page in one call. Use the documented shape: `layout: {"mode":"vertical"|"horizontal","gap","pad","align_main","align_cross"}`, `sizing_w`/`sizing_h`: `fixed|hug|fill`, text `size`/`weight`/`color`. Flat `layout: "vertical"` left frames at 100×100 and clipped text (lint R049), so the system prompt should include the documented example.
- The `.bleed` file is written to disk and can be downloaded or opened in the Bleed editor.

### Render

- `render_png` over MCP returned an image content block plus metadata with `headless: true` and the `renderer` used.
- With Chrome installed (`/usr/bin/google-chrome`, Chrome 157 here), `--renderer auto` used headless Chrome and reported `renderer: "webgl2"`, with real Inter text. One page render took about 5 s, mostly Chrome startup.
- `--renderer cpu` needs no Chrome, is fast, but draws text in a blocky fallback font. Use it only as a fallback and label the renderer shown in the UI from the metadata.
- Bleed finds Chrome at `/usr/bin/google-chrome`, `/usr/bin/google-chrome-stable`, `/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/snap/bin/chromium`, `/opt/google/chrome/chrome`, or `BLEED_CHROME`.

### Code export, headless

- `export_code {id?, lang}` works over MCP and via `bleed --file … exec export.code`. `lang`: `css`, `html`, `tailwind`, `react`, `swiftui`, `blood`, `tokens`, `dtcg`. Verified `html`, `react`, `tailwind`, `css` on the showcase sample and `html`/`react` on a generated page.
- `exec {"cmd":"export.html","params":{"standalone":true}}` returns a complete `<!doctype html>` document with inline CSS and no external resources. Loaded in headless Chrome at 1200×800 it matched Bleed's own render closely (same layout, colors and text).
- The React export wraps the page in `<div className="w-[100px] h-[100px]">` (the page node size) around an absolutely positioned frame. Show React as code; use the standalone HTML in a sandboxed iframe for the live preview. Do not compile React in the browser for the MVP.

### Hosted MCP

- `https://bleed.build/mcp` answers (GET → 405, `allow: POST, DELETE, OPTIONS`). Not used: the local server works, and the docs say the hosted server can read requests in memory.

### npm and the install gate

- **Bleed publishes no npm package.** Registry lookups for `bleed-design`, `@bleed/mcp`, `bleed-mcp`, `@r44vc0rp/bleed` returned not found; npm `bleed` (0.0.2, 2014, "Bleeds memory…") is an unrelated package. So no Bleed npm publish time applies.
- The GitHub release binary is not an npm package, so `minimumReleaseAge` does not apply to it. It is pinned by version and sha256 instead.
- `openai` SDK: `7.82.1` published 2026-12-23T03:12:49Z, older than 72 h. Pin an exact version that is at least 72 h old at install time.

### Publisher claims (not measured here unless noted)

- README: "3.4 MiB for the whole editor, compressed with Brotli" (llms-full says 3.55 MiB). Not measured.
- README/llms-full: "83 document tools, 7 project tools, and 319 RPC commands. 157 design rules". The 83 + 7 tools and 319 commands match the counts above; 157 rules not checked.
- README: "Renders use WebGPU and real fonts when Chrome is installed, and a CPU renderer when it isn't." Consistent with what was observed (Chrome path reported `webgl2`).

## Install-gate and binary decision

- Create `apps/bleed-agent-canvas/bunfig.toml` with `[install] minimumReleaseAge = 259200` before any install. Keep it.
- **Download the binary at setup; do not vendor it.** 35 MB compressed / ~70 MB extracted is too large to commit without a good reason, and a checksum-verified download is enough.
- `scripts/setup-bleed.ts` (run by `postinstall` and by `bun run setup`): if `.bleed/v0.1.0-alpha.6/Bleed.AppDir/usr/bin/bleed` is missing, download `https://github.com/R44VC0RP/bleed/releases/download/v0.1.0-alpha.6/Bleed-linux-x86_64.tar.gz`, check sha256 equals `db16e6a20adb6e272614722b7e101716f45dc2e43bd1995705f8968ff261b3ac`, abort on mismatch, extract with `tar` into `.bleed/v0.1.0-alpha.6/`. Skip the download if already present and valid. `.bleed/` is gitignored. If the download fails, `bun install` still succeeds; the server reports "Bleed binary not installed" and replay still works.
- Linux x86-64 only. On other platforms show a clear message.
- Pin every npm dependency to an exact version.

## Architecture (chosen: local `bleed mcp`)

Preferred option is available and verified, so no fallback is needed.

```
Browser UI (Vite + React + TS + shadcn/ui)
  BriefInput   ModeBadge (Live | Replay)   ToolCallLog   RenderPane   ExportPane (HTML preview iframe | HTML code | React code)   Download .bleed
        │ POST /api/run { brief }  → SSE stream of events        GET /api/mode   GET /api/fixture
        ▼
Bun server (server/index.ts)
  setup        finds .bleed/v0.1.0-alpha.6/.../usr/bin/bleed
  bleed-mcp.ts spawns `bleed mcp --renderer auto --projects-dir <runs/<id>>`, JSON-RPC over stdio
  agent.ts     OpenAI Responses API tool loop; MCP tools → function tools (allowlist); executes calls on bleed mcp
  session.ts   per run: tool log, render PNG, export html/react, .bleed bytes
  fixture.ts   loads the labeled fixture for replay
fixtures/      recorded or scripted session + render PNG + exports + .bleed
scripts/setup-bleed.ts, scripts/record-fixture.ts, scripts/capture.ts
```

- One `bleed mcp` process per run, in a fresh `runs/<id>/` directory. Kill it when the run ends.
- Tools given to the model (allowlist, keeps the prompt small): `project_create`, `doc_info`, `tree_get`, `node_create_tree`, `node_update`, `text_set`, `layout_set`, `style_set_fill`, `batch_run`, `lint_check`, `render_png`, `export_code`, plus `exec` limited to read commands (`export.html`, `tree.outline`, `agent.commands`). Pass `render_png` images back to the model so it can check its work. Cap at ~25 tool calls and ~3 minutes per run.
- The system prompt includes the brief, the `node_create_tree` example from the tool description, and "render, inspect, fix lint, then export".
- After the model finishes, the server itself calls `render_png`, `export_code {lang:"html"}`, `export_code {lang:"react"}`, `exec export.html {standalone:true}`, and `export_bleed`, so the outputs shown always come from Bleed, not from the model.
- Stream events over SSE: `tool_call` (name, args, start), `tool_result` (duration, short result, image), `render`, `export`, `done`, `error`.
- The OpenAI key stays on the server. Never log it, return it, or bundle it. `GET /api/mode` returns `{ mode: "live" | "replay", bleed: {...}, renderer }`. Optional `OPENAI_MODEL` (default a current tool-calling model available to the key, e.g. `gpt-6.2-sol`).

## Honest design

- **Live**: only when `OPENAI_API_KEY` is set and the user starts a run. Badge "Live · OpenAI <model> · local bleed mcp".
- **Replay**: default without a key, and always available. Badge names the fixture kind:
  - "Recorded agent session · <model> · recorded <timestamp IST>" only if a real OpenAI agent session was captured.
  - "Scripted MCP session (no model) · recorded <timestamp IST>" if the fixture was produced by a script driving `bleed mcp` directly.
  - "Hand-authored" if any part was written by hand.
- Never present a fixture as live output. Replay animates the logged calls with their recorded timing and says "replay".
- **Planning-time status:** the box `OPENAI_API_KEY` was rejected by OpenAI (`401 invalid_api_key` on `/v1/models`, `/v1/responses`, `/v1/chat/completions`), so no real agent session could be recorded. A scripted MCP session for the brief "pricing page for a coffee subscription" was recorded instead (9 calls: `project_create`, `doc_info`, `node_create_tree`, `render_png`, `lint_check`, `export_code` html, `export_code` react, `exec export.html`, `export_bleed`; webgl2 render 1200×800). It is kept outside the repo at `/workspace/bleed-research/scripted/`. The build may regenerate it with `scripts/record-fixture.ts` and must label it "Scripted MCP session (no model)". If the build environment has a working key, record a real session and label it as recorded, with model and time.
- Show the renderer actually used (`webgl2` via headless Chrome, or `cpu`) from Bleed's metadata.
- Publisher claims go in a separate "Publisher claims (not measured here)" note.
- Credit "Bleed by Ryan Vogel, MIT." Say the demo is unofficial and not affiliated with the author. Show the pinned Bleed version `v0.1.0-alpha.6`.

## Single-user MVP

In:

- Brief input with example chips, Run button, mode badge, Bleed version and renderer.
- Streaming tool-call log: index, tool name, arguments (collapsible), duration, result summary, thumbnail for `render_png`.
- Render pane: final PNG from Bleed, plus a download link for the `.bleed` file.
- Export pane: sandboxed iframe (`sandbox=""`) with the standalone HTML export, and tabs for HTML and React code with copy buttons.
- Replay of the fixture without a key.
- Errors: missing binary, missing Chrome (falls back to CPU renderer, labeled), invalid key (401), rate limit (429), tool-call cap reached.
- README and one root README Demos row.

Out: hosted MCP, `bdp_` pairing with the editor, editing the design in the app, embedding the Bleed editor, React compilation in the browser, Tailwind/SwiftUI/Blood export tabs, image generation, multi-user sessions, deployment, vendoring the binary.

## Stack (one line each)

- **Bun + Vite + React + TS**: repo standard; reuse the Vite/React/shadcn pins from `apps/bloodwright-agent-diff`.
- **shadcn/ui, minimalist preset**: input, button, badge, tabs, scroll area, card on demand.
- **`openai` SDK, exact pin ≥ 72 h old (e.g. 7.82.1)**: Responses API tool calling.
- **Bleed v0.1.0-alpha.6 Linux x86-64 binary**, downloaded and sha256-checked at setup: local MCP server, renderer, code export.
- **System Chrome** (`/usr/bin/google-chrome`): Bleed's headless webgl2 renderer; also used by Playwright for capture if needed.
- **SSE**: stream tool calls to the UI with no extra dependency.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install); write `bunfig.toml` with `minimumReleaseAge = 259200`; `scripts/setup-bleed.ts` with pinned URL and sha256; prove `bleed mcp` starts and lists 90 tools.
2. MCP stdio client: initialize, tools/list, tools/call, image extraction, process cleanup.
3. Fixture: regenerate the scripted session (or record a real agent session if a valid key exists), store JSONL + PNG + exports + `.bleed`, with a `kind` field that drives the label.
4. Replay path end to end in the UI: log, render, HTML preview, code tabs.
5. Live agent loop with OpenAI, allowlist, caps, SSE streaming, error handling.
6. Labels, claims note, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout the first `bun install && bun test` passes. **No test may run a build, start the dev server, spawn `bleed`, launch Chrome, call OpenAI, or use the network, under the default 5 s timeout.** (`postinstall` may download Bleed; tests must not depend on it being present.)
- Cover: pinned release tag, URL and sha256 constant; checksum check rejects a wrong digest (use a small buffer); MCP newline framing and response matching by id; tool allowlist; fixture `kind` maps to the right label and never says "live"; fixture has no key-like strings; export HTML is a standalone document; iframe uses `sandbox=""`; `minimumReleaseAge = 259200` in bunfig.

## Acceptance criteria (cloud agent)

- `cd apps/bleed-agent-canvas && bun install && bun run dev` works; without a key the replay works.
- With a valid `OPENAI_API_KEY`, a live run builds a design through local `bleed mcp` and shows the tool log, render and export. If no valid key is available, say so in the PR and show the labeled replay.
- Fresh worktree: delete `dist/` and `node_modules/`, run `bun install && bun test` first; repeat at least 3 times; all pass under 5 s. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch only `apps/bleed-agent-canvas/` plus one root README Demos row. Branch from latest main and rebase before opening the PR. Never create a new repo. Open exactly one PR. No API keys in the repo. Keep `minimumReleaseAge = 259200`.
- PR includes at least one screenshot and at least one mp4 (h264/yuv420p) showing a run (replay is fine if labeled): brief, tool-call log, render, export preview. Take the screenshot in a separate browser session from the video. Check every frame: no blank, white or black frames, no layout flashes or viewport-resize glitches.
- Honest labels as listed above.

## Risks

- Alpha software: CLI flags or tool schemas may change between releases. Pin alpha.6 and its sha256.
- Setup needs GitHub download access; if blocked, replay still works from committed fixture outputs, but live runs and fresh renders need the binary.
- Without Chrome, renders use the CPU renderer with blocky text. Label the renderer.
- First webgl2 render costs about 5 s of Chrome startup.
- Model may produce weak layouts or wrong `node_create_tree` shapes; lint output and render feedback help, and the cap stops runaway loops.
- No valid OpenAI key on the planning box, so the fixture is scripted unless the build environment has one.
- React export page wrapper is 100×100; preview uses standalone HTML instead.

## Deferred

Hosted MCP (labeled) mode, pairing with the open editor via `bdp_`, in-app editing, Tailwind/CSS export tabs, Set-of-Marks renders, switching to a newer Bleed release, deployment.

## Post notes

Honest framing: the agent edits a real Bleed document through the local `bleed mcp` server; the render and code export come from Bleed itself. Live runs need an OpenAI key; without one the app replays a labeled fixture, which is a scripted MCP session unless a real agent session was recorded. Credit Ryan Vogel; MIT.
