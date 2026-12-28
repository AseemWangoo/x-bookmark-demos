# Bloodwright Agent Diff

A one-screen comparison that runs the same scripted Corner shop task twice: once through Bloodwright's agent/MCP path (`bloodwright-core`, diff ARIA snapshots) and once through stock Playwright, on the same local Chromium binary.

```bash
cd apps/bloodwright-agent-diff && bun install && bun run dev
```

Open http://127.0.0.1:5173. No API keys, no model, no external sites.

## What it measures

Press **Run comparison**. The Bloodwright lane runs first, then the Playwright lane, each in a fresh worker process and browser profile.

The live panel reports, **measured on this machine**:

- wall time from worker start through the final snapshot
- peak sampled PSS from `/proc/<pid>/smaps_rollup` over the worker process tree (Linux)
- returned UTF-8 bytes and `o200k_base` tokens (`gpt-tokenizer`) per step and in total

The header shows the browser binary and version, the runtime, and the run count. The default is one run; **Run 3 times** reports the median.

The task is scripted with no model.

Token counts are tool-output volume, not billable model tokens. Requests, MCP framing, and tool schemas are excluded.

Per-step output formats differ: Bloodwright returns diff snapshots with refs; Playwright returns a full `ariaSnapshot()`. Sizes compare each tool's own output.

The comparison is end to end on the same Chromium with each tool's default launch flags. Bloodwright adds low-memory flags and keeps the sandbox on. Blood Browser is not used.

If `/proc` PSS is unreadable, the UI shows **memory unavailable**.

## Lanes

Lane 1 spawns the vendored MCP server:

```bash
bun vendor/bloodwright-core/cli.js mcp --engine chromium
```

and calls `browser_open`, `browser_snapshot` (with `diff: true` after the first snapshot), `browser_click`, `browser_fill`, and the other tools the task needs. If that MCP server is unreliable under Bun, the lane falls back to `SessionManager` from `bloodwright-core/session` and labels itself **Bloodwright session API (same code as the MCP server)**.

Lane 2 is stock Playwright `1.66.1`, with `page.locator("body").ariaSnapshot()` at the same checkpoints.

Both lanes launch the same Chromium-family binary by explicit `executablePath`. Search order: `BLOODWRIGHT_DEMO_BROWSER`, `/usr/bin/google-chrome`, `google-chrome-stable`, `chromium`, `chromium-browser`. This demo does not download Playwright browsers.

## Fixture

`fixture/shop/` is a hand-authored Corner shop served on loopback: product list, search, add-to-cart, cart, checkout, confirmation. Generated for this demo, CC0.

## Honesty

Measured numbers are labeled **measured on this machine**. If a saved result is replayed, it is labeled **recorded run** with its timestamp. Hand-written sample output would be labeled **hand-authored**. The default path executes live.

Publisher claims sit in a separate **Publisher claims (not measured here)** box:

- 9.2x faster / 87% less RAM: Bloodwright + Blood Browser vs Playwright + Chrome (author's post).
- README: the published npm adapter on the same Chrome is 19–50% slower and uses 47–58% more PSS than stock Playwright (bloodwright-core@0.1.0-alpha.0).
- 55% fewer tokens than @playwright/mcp: the author's own claim.

Those figures are not this demo's results.

npm `bloodwright` (Thimorrow) is a different project; this demo uses `bloodwright-core` by raihankhan-rk.

`bloodwright-core@0.1.0-alpha.1` is vendored from the official npm tarball because that release is younger than the 72-hour install gate. `bunfig.toml` keeps `minimumReleaseAge = 259200`. The app depends on `"bloodwright-core": "file:./vendor/bloodwright-core"`.

## Credit

Bloodwright by Raihan Khan, Apache-2.0.

Unofficial demo, not affiliated with the author.
