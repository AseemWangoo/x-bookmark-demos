# Bleed Agent Canvas

A one-screen app: type a one-line brief, and an OpenAI agent drives **Bleed's local MCP server** (`bleed mcp` over stdio) to build an editable `.bleed` design. The UI streams each MCP tool call, then shows Bleed's PNG render, a `.bleed` download, and a sandboxed preview of Bleed's standalone HTML export next to the HTML and React code.

```bash
cd apps/bleed-agent-canvas && bun install && bun run dev
```

Open http://127.0.0.1:5173.

## Live and replay

Live runs need `OPENAI_API_KEY` in the environment. The key stays on the server. It is never committed, logged, returned, or bundled. Live runs are labeled **Live · OpenAI &lt;model&gt; · local bleed mcp**.

This build environment had no valid OpenAI key, so the committed fixture is a scripted MCP session, not a model run. Without a key, **Replay fixture** plays that session and labels it:

**Scripted MCP session (no model) · recorded 30 Dec 2026, 10:39 am IST**

The badge never presents the fixture as live output. Replay is also available when a key is present.

The renderer shown in the UI comes from Bleed's metadata: `webgl2` via headless Chrome, or `cpu`.

## Bleed binary

Bleed publishes no npm package. `bun install` runs `scripts/setup-bleed.ts`, which downloads

`https://github.com/R44VC0RP/bleed/releases/download/v0.1.0-alpha.6/Bleed-linux-x86_64.tar.gz`

checks sha256 `db16e6a20adb6e272614722b7e101716f45dc2e43bd1995705f8968ff261b3ac`, and extracts into gitignored `.bleed/`. The CLI is `Bleed.AppDir/usr/bin/bleed`. A failed download does not fail `bun install`; the app then reports that the binary is missing and replay still works. Linux x86-64 only.

The demo uses local `bleed mcp --renderer auto --projects-dir <run dir>`, not the hosted `https://bleed.build/mcp`.

The model sees this tool allowlist: `project_create`, `doc_info`, `tree_get`, `node_create_tree`, `node_update`, `text_set`, `layout_set`, `style_set_fill`, `batch_run`, `lint_check`, `render_png`, `export_code`, and `exec` limited to read commands (`export.html`, `tree.outline`, `agent.commands`). After the agent finishes, the server itself calls `render_png`, `export_code` html, `export_code` react, `exec export.html` with `standalone: true`, and `export_bleed`.

`minimumReleaseAge = 259200` stays in `bunfig.toml`. npm dependencies are exact pins.

## Counted here vs publisher claims

Counted during planning: 83 document tools + 7 project tools and 319 RPC commands.

## Publisher claims (not measured here)

- 3.4 MiB for the whole editor, compressed with Brotli
- 157 design rules

## Credit

Bleed by Ryan Vogel, MIT.

Pinned Bleed version v0.1.0-alpha.6.

Unofficial demo, not affiliated with the author.
