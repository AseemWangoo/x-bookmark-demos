# Bloodwright Agent Diff: PLAN

Sources (read 2026-12-28, ~10:40 AM IST):

- Post: https://x.com/raihankhan_rk/status/2137284999456116914 (27 Dec 2026), the headline "Bloodwright + Blood Browser vs Playwright + Chrome" comparison.
- Author's CLI/MCP post: https://x.com/raihankhan_rk/status/2137103592448471074 (27 Dec 2026, 08:29 UTC = 1:59 PM IST), the "55.1% fewer tool-output tokens vs @playwright/mcp" claim.
- Repo: https://github.com/raihankhan-rk/bloodwright at `1f31201` (27 Dec 2026, 09:27 UTC = 2:57 PM IST): `README.md`, `docs/AGENTS.md`, `docs/MIGRATION.md`, `benchmarks/README.md`, `benchmarks/cli-mcp-results.json`, `skills/bloodwright/SKILL.md`, `LICENSE` (Apache-2.0), and `packages/bloodwright/` sources and `.d.ts` files.
- npm: `bloodwright-core` (maintainer `raihankhan_rk`, Apache-2.0, `latest` = `0.1.0-alpha.1`) and the unrelated `bloodwright` (maintainer `thimorrow`). Registry `time` checked 28 Dec 2026.

## Goal

A one-screen comparison that runs the **same scripted multi-step browser task twice** on a **bundled local fixture site**: once through **Bloodwright's agent/MCP path** (`bloodwright-core`, which returns diff-only ARIA snapshots) and once through **stock Playwright** on the **same local Chromium binary**. A live panel compares wall time, peak memory, and the page data (bytes and `o200k_base` tokens) returned per step. A diff view shows exactly what Bloodwright's MCP path returned after each action. No API keys, no model, no external sites. It starts with `bun install && bun run dev`.

## Verified facts

### Package and versions

- npm **`bloodwright-core`**: `0.0.0-stage` (26 Dec 2026, 20:59 UTC), `0.1.0-alpha.0` (26 Dec 2026, 21:02 UTC), **`0.1.0-alpha.1`** (27 Dec 2026, 09:30:12 UTC = 3:00 PM IST). Only `0.1.0-alpha.1` has the CLI, `./mcp`, `./session`, `./snapshot`, `./daemon` and `./test` exports.
- `0.1.0-alpha.1` depends on `playwright@^1.66.1`; `@playwright/test@^1.66.1` is an optional peer. Engines: Node >= 22.4. ESM only. License Apache-2.0, author Raihan Khan.
- Tarball `https://registry.npmjs.org/bloodwright-core/-/bloodwright-core-0.1.0-alpha.1.tgz`: sha256 `a1861b135641aa6219622ecf2181ab7c04b5b811839f6fedf286ff2aabc5694b`, integrity `sha512-3edM8Vym8E7+SBlSwOm7KYHD4WX+ULzd5i4tUpDnk2ZqC85Wc7/nG9kNWBoqlEgMWigXX63N8w1zV2c47CB4Vg==`. It contains `LICENSE`, `README.md`, `package.json`, and the `.js`/`.d.ts` files. Its sources match repo commit `1f31201` `packages/bloodwright/` (only tests, `package-lock.json` and `typecheck.mts` are extra in git).
- npm **`bloodwright`** (`latest` 0.1.2, maintainer `thimorrow`, repo `Thimorrow/bloodwright`, "Experimental Blood browser driver and TypeScript test runner") is a **different project**. `docs/AGENTS.md` and the skill both warn about this.
- `playwright@1.66.1` was published 17 Dec 2026, 23:43 UTC, so it clears the 72-hour gate. Sibling apps pin `playwright@1.66.0`, which is below bloodwright-core's `^1.66.1` range, so pin **1.66.1**.

### Real APIs (checked against the package and by running it)

- **Drop-in launcher:** `import { chromium } from 'bloodwright-core'`; `chromium.launch({ engine: 'chromium', executablePath })`. It launches the browser and attaches Playwright over CDP (`connectOverCDP`). `engine: 'auto'` (default) prefers Blood Browser if installed, then Chrome/Chromium/Edge/Brave on PATH. `BLOODWRIGHT_BROWSER_PATH` or `executablePath` picks a binary. Local Chromium launches use low-memory flags by default (`lowMemory: false` opts out). Unlike Playwright, Bloodwright leaves the Chromium sandbox on by default (`chromiumSandbox: false` adds `--no-sandbox`).
- **Diff-only snapshot API: yes, it exists.**
  - `bloodwright-core/snapshot` exports `formatAriaTree(nodes, { interactive })`, `diffSnapshots(previousLines, currentLines)` (returns `{ changed, text, added, removed }`; unchanged gives `"(no changes)"`) and `parseRef`.
  - `bloodwright-core/session` exports `SessionManager` with `open({ url, engine, executablePath, headless, lowMemory })`, `snapshot({ diff, interactive })` (returns `{ text, isDiff, changed, refsCount, url, title }`), `click`, `fill`, `type`, `press`, `hover`, `select`, `text`, `eval`, `screenshot`, tabs, navigation, `wait`, `close`, `closeAll`. Targets are refs (`@e1` / `e1`) from the latest snapshot or Playwright selectors. Snapshots come from CDP `Accessibility.getFullAXTree`. The first `diff: true` snapshot of a tab returns the full tree (`isDiff: false`); later ones return the diff against the previous snapshot of that tab. Refs are cleared on navigation.
  - `bloodwright-core/mcp` exports `createMcpServer` / `startMcpServer` (stdio JSON-RPC). The CLI runs it as `bloodwright mcp [--engine auto|blood|chromium]`. Tools are `browser_open`, `browser_snapshot` (`diff`, `interactive`), `browser_click`, `browser_fill`, `browser_type`, `browser_press`, `browser_hover`, `browser_select`, `browser_text`, `browser_eval`, `browser_screenshot`, tabs, navigation, `browser_wait`, `browser_close`. The MCP server calls the same `SessionManager`. Snapshot and text results come back as one MCP text content block.
  - Probed on this machine (Bun 1.4.4, Node 24.24.0, `/usr/bin/google-chrome` 157.0.8103.78): the vendored package installed via `file:`; both `bloodwright-core` and `playwright@1.66.1` launched system Chrome headless; `bun cli.js mcp --engine chromium` answered `initialize` as `bloodwright 0.1.0-alpha.1`, listed 20 tools, and returned a full snapshot, then diff snapshots such as `- textbox "Search" [ref=e3]` / `+ textbox "Search" [ref=e3] [focused] value="mug"` after a fill. Keep stdin open between requests; closing stdin ends the session.
- **Stock Playwright observation:** `page.locator('body').ariaSnapshot()` returns a full YAML-like ARIA snapshot with no refs and no diff mode. Playwright has no built-in diff-only snapshot, so the Playwright lane returns a full snapshot after every step. The two formats differ, so per-step sizes compare each tool's own output, not identical wire calls (the upstream benchmark says the same).

### Claims (publisher claims, not demo results)

- Headline post: "Bloodwright + Blood Browser vs Playwright + Chrome, side by side on the same Mac. 36 workflows, 252 screenshots. 2.51s vs 20.71s (9.2x faster median). 150 MiB vs 1,120 MiB peak RAM (87% less)." This compares **Bloodwright plus Blood Browser** against **Playwright plus Chrome**, so it changes the browser as well as the automation layer.
- Repo README, published npm package on the **same Chrome** `156.0.8078.47` vs stock Playwright `1.66.1`: `bloodwright-core@0.1.0-alpha.0` Playwright adapter **19–50% slower** and **47–58% more PSS**; direct CDP 29% faster for the blank-tab workload and 26–30% more PSS. The README also says the from-source adapter is 6–26% slower and uses 5–7% more PSS, and that "If you already use stock Playwright with Chrome and don't need Bloodwright's browser selection, stick with stock Playwright." It describes the project as pre-alpha.
- Author's CLI/MCP post: "55.1% fewer tool-output tokens vs @playwright/mcp (3,267 vs 7,283)", plus 3.3x faster than @playwright/mcp. This is the **author's own claim**, from `benchmarks/cli-mcp-bench.mjs` on the source checkout, 3 runs, scripted tool comparison with no model. `benchmarks/README.md`: tokens are exact `o200k_base` counts of tool output only, "tool-output volume, not a model provider's billable tokens"; memory is sampled peak PSS; three runs are "descriptive, not enough to establish a general performance ranking".

## Install gate decision

- `bloodwright-core@0.1.0-alpha.1` was published 2026-12-27T09:30:12Z. It clears `minimumReleaseAge = 259200` at **2026-12-30T09:30:12Z = 3:00 PM IST on 30 Dec 2026**. No older version has the MCP/session/snapshot exports.
- **Decision: vendor it**, as `oracle-bug-hunt` did for `@tanstack/oracles`. Unpack the official tarball unchanged into `apps/bloodwright-agent-diff/vendor/bloodwright-core/` (keep `LICENSE`) and depend on `"bloodwright-core": "file:./vendor/bloodwright-core"`. The build can start now, `bun install` never fetches `bloodwright-core` from the registry, and the gate is not weakened. After 30 Dec 2026, 3:00 PM IST, a later change may switch to the registry pin `bloodwright-core@0.1.0-alpha.1` without touching the gate.
- Playwright and Chromium: pin `playwright@1.66.1` (clears the gate). Do **not** download Playwright's bundled Chromium. Both lanes launch the same system Chromium-family binary, found in this order: `BLOODWRIGHT_DEMO_BROWSER`, `/usr/bin/google-chrome`, `google-chrome-stable`, `chromium`, `chromium-browser`. Bloodwright's own PATH search finds `google-chrome`, but pass `executablePath` explicitly so both lanes provably use one binary. This box has `/usr/bin/google-chrome` 157 and no `~/.cache/ms-playwright`. If no Chromium-family binary exists, the UI says so and the run is disabled; do not fall back to a download inside tests.
- `gpt-tokenizer@4.1.2` (published 10 Nov 2026) clears the gate and gives exact `o200k_base` counts, the same encoding as the upstream benchmark.

## Honest design

Required labels, in the UI and the README:

- Measured numbers are labeled **"measured on this machine"** and show the browser binary and version, runtime, run count, and that the task is scripted (no model).
- Publisher claims sit in a separate "Publisher claims (not measured here)" box:
  - "9.2x faster / 87% less RAM: Bloodwright + Blood Browser vs Playwright + Chrome (author's post)."
  - "README: the published npm adapter on the same Chrome is 19–50% slower and uses 47–58% more PSS than stock Playwright (`bloodwright-core@0.1.0-alpha.0`)."
  - "55% fewer tokens than @playwright/mcp: the author's own claim."
- Never present a publisher claim as this demo's result, and never rescale or restate claims as measurements.
- If a run is replayed from a saved result instead of executed, label it **"recorded run"** with its timestamp; if any sample output is written by hand, label it **"hand-authored"**. The default path executes live.
- Note: "npm `bloodwright` (Thimorrow) is a different project; this demo uses `bloodwright-core` by raihankhan-rk."
- Say the comparison is Bloodwright's MCP path vs stock Playwright on the same Chromium, with each tool's default launch flags (Bloodwright adds low-memory flags and keeps the sandbox on), so it is end to end, not driver-only. Blood Browser is not used.
- Say per-step output formats differ (Bloodwright diff snapshots with refs vs Playwright full `ariaSnapshot`), and token counts are tool-output volume, not billable model tokens.
- Credit: "Bloodwright by Raihan Khan, Apache-2.0." Say the demo is unofficial and not affiliated with the author.

## Single-user MVP

In:

- Header: title, `cd apps/bloodwright-agent-diff && bun install && bun run dev`, detected browser and version, credit, unofficial line, vendored-version note.
- Fixture site: a small bundled static site served by the local Bun server on loopback, "Corner shop": product list, search box, add-to-cart buttons, cart page, checkout form (name, delivery option), confirmation. Hand-written for this demo (CC0). No external URL in the MVP.
- Scripted task (same steps for both lanes, about 8–10 steps): open shop, snapshot, search, snapshot, add two items, open cart, snapshot, fill checkout, choose delivery, place order, final snapshot, verify confirmation text.
- **Run comparison** button: runs the Bloodwright MCP lane and the Playwright lane serially (never in parallel), each in its own fresh worker process and browser profile.
- Live comparison panel: wall time, peak sampled PSS, total returned bytes, total `o200k_base` tokens, and per-step bars of returned tokens for both lanes.
- Step timeline: each step with its action, duration, and returned size for both lanes.
- Diff view: the exact text the Bloodwright MCP path returned after each action, with `+`/`-` lines colored, and `isDiff`/`changed` state; beside it, the full Playwright `ariaSnapshot` returned at the same step.
- Publisher-claims box, separate from results.
- One root README Demos row.

Out: Blood Browser, direct CDP lane, Python SDK, `@playwright/mcp` or `agent-browser` lanes, arbitrary external URLs, running a model, parallel lanes, deployment, weakening bunfig.

## Measurement

- **Wall time:** worker start through the final snapshot response of that lane, including browser launch, excluding fixture-server startup and tokenization. Report one run by default; a "Run 3 times" option may show the median. Label the run count.
- **Peak memory:** sample `/proc/<pid>/smaps_rollup` `Pss` about every 20–50 ms for the worker process and all its descendants (browser and helpers), found by walking `/proc/*/stat` PPID links and also matching the lane's temporary profile dir so reparented browser processes are counted. Peak = largest sampled sum. Label "peak sampled PSS (Linux), measured on this machine". If `/proc` PSS is unreadable, show "memory unavailable" rather than a substitute. Summed RSS may be shown only as secondary, noting it double-counts shared pages.
- **Page data / tokens per step:** for Bloodwright, the text of the MCP `content` blocks returned by each `browser_snapshot` (and any text returned by actions); for Playwright, the `ariaSnapshot()` string taken at the same checkpoints. Record UTF-8 bytes and `gpt-tokenizer` `o200k_base` token counts per step and in total. Exclude requests, MCP framing and tool schemas, matching the upstream token scope, and say so.
- Each lane runs in a fresh subprocess so memory does not include the other lane or the UI server.

## Architecture

```
Browser UI (Vite + React + TS + shadcn/ui)
  Header   RunControls   ComparisonPanel   StepTimeline   DiffView   ClaimsBox
        │ POST /api/run { runs: 1 | 3 }      GET /api/health
        ▼
Bun server (server/index.ts)
  fixture/            static "Corner shop" site on loopback
  runner.ts           runs lanes serially, spawns workers, collects results
  workers/bloodwright-mcp.ts   spawns `bun vendor/bloodwright-core/cli.js mcp --engine chromium`, JSON-RPC over stdio
  workers/playwright.ts        stock playwright, same executablePath, ariaSnapshot checkpoints
  memory.ts           /proc PSS sampler over the worker process tree
  tokens.ts           bytes + gpt-tokenizer o200k_base
  browser.ts          finds the one Chromium-family binary
shared/
  task.ts             scripted steps (selectors / refs) shared by both lanes
  types.ts            run result types
  labels.ts           "measured on this machine", claim labels, recorded/hand-authored labels
vendor/bloodwright-core/   unpacked official bloodwright-core@0.1.0-alpha.1 tarball + LICENSE
```

The Bloodwright worker drives the real MCP stdio server, so the diff view shows what an MCP client would receive. If spawning the MCP server proves unreliable under Bun, fall back to `SessionManager` from `bloodwright-core/session` (the same code the MCP server calls) and label the lane "Bloodwright session API (same code as the MCP server)".

## Stack (one line each)

- **Bun + Vite + React + TS + shadcn/ui**: one-screen comparison; reuse pins from `apps/intellect-4-rlm-studio`.
- **Vendored `bloodwright-core@0.1.0-alpha.1`** via `file:`: MCP server, diff snapshots; avoids the age gate without weakening it.
- **`playwright@1.66.1`**: stock lane and the dependency bloodwright-core needs.
- **`gpt-tokenizer@4.1.2`**: exact `o200k_base` counts.
- **System Chromium (`/usr/bin/google-chrome`)**: same binary for both lanes; no browser download.
- **Playwright** also captures the screenshot and mp4.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install); write `bunfig.toml` with `minimumReleaseAge = 259200` before `bun install`; vendor the tarball; prove install (no registry fetch of `bloodwright-core`), build, and a headless launch of system Chrome from both lanes.
2. Fixture site and scripted task; Playwright lane with aria snapshots.
3. Bloodwright MCP lane over stdio with diff snapshots; record exact returned text per step.
4. Memory sampler, token/byte counts, wall time, serial runner with fresh workers.
5. UI: comparison panel, step timeline, diff view, claims box, labels.
6. Tests, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout, the first `bun install && bun test` must pass. **No test may run `bun run build`, start the dev server, launch a browser, or call the network under the default 5 s timeout.** Browser runs are exercised manually or by the capture script, not by `bun test`.
- Cover: vendored package is `bloodwright-core` 0.1.0-alpha.1, Apache-2.0, with `LICENSE`, depended on via `file:./vendor/bloodwright-core`, lockfile has no registry `bloodwright-core` tarball, and `minimumReleaseAge = 259200`; both lanes use the same task steps; token and byte counting on fixed strings; PSS parsing and process-tree collection on fixture `/proc`-like data; peak calculation; MCP JSON-RPC message framing and result extraction; diff line classification (`+`, `-`, `...`, `(no changes)`); labels present ("measured on this machine", the three claim labels, the Thimorrow note); fixture site files exist.

## Acceptance criteria (cloud agent)

- `cd apps/bloodwright-agent-diff && bun install && bun run dev` works with no key and no network beyond localhost.
- In a fresh worktree of the PR head, delete `dist/` and `node_modules/`, then run `bun install && bun test` as the first run; repeat at least 3 times; all pass. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch **only** `apps/bloodwright-agent-diff/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**. No API keys in the repo.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`. Do not add `bloodwright-core` or `bloodwright` as a registry dependency.
- Both lanes run the same task on the same Chromium binary, and the result shows that binary and version.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** showing a comparison run: both lanes executing the task, the live comparison panel, and the diff view stepping through Bloodwright's returned diffs. Check every extracted frame: no blank, white or black frames, and no layout flashes or viewport-resize glitches (including from full-page screenshots; take the screenshot in a separate session from the video).
- Honest labels as listed above.

## Risks

- Pre-alpha package: MCP/session behavior may differ from docs; the fallback to `SessionManager` is labeled.
- Timing and memory vary run to run on a shared VM; one run is noisy. Show run count and avoid declaring a winner beyond the measured numbers.
- Bloodwright and Playwright use different default flags and different snapshot formats; the UI must say the comparison is end to end.
- PSS sampling can miss short spikes or reparented processes; document the method.
- Vendored code must stay unmodified and carry its Apache-2.0 license.
- Media capture previously produced a layout flash from a full-page screenshot; capture screenshot separately and scan every frame.

## Deferred

Blood Browser lane, direct CDP lane, `@playwright/mcp` comparison, external URLs, switching from vendored to registry `bloodwright-core` after 30 Dec 2026 3:00 PM IST, deployment.

## Post notes

Honest framing: the 9.2x / 87% headline compares Bloodwright + Blood Browser with Playwright + Chrome; on the same Chrome the README reports the npm adapter slower and heavier; the 55% token figure is the author's claim. The demo shows only its own measurements, labeled "measured on this machine". Credit Raihan Khan; Apache-2.0.
