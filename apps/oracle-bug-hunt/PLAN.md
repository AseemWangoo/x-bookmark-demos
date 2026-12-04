# Oracle Bug Hunt: PLAN

Sources (read 2026-12-04, ~03:40 UTC / 9:10 AM IST):

- Official blog: [Introducing TanStack Oracles](https://tanstack.com/blog/introducing-tanstack-oracles) (Kyle Mathews, Thursday 3 Dec 2026) — early-preview framing
- npm package [`@tanstack/oracles`](https://www.npmjs.com/package/@tanstack/oracles) (publish `time`, `license`, `engines`, `peerDependencies`, `bin`, `exports`; tarball `@tanstack/oracles@0.0.1` unpacked and read)
- Packed `0.0.1` `README.md`, `LICENSE` (MIT, Copyright (c) 2026-present Tanner Linsley), public types in `dist/esm/*.d.ts`, and `oracle-gaps --help` from `oracle-gaps/index.mjs` / `args.mjs`
- Packed docs of note: `docs/intro.md`, `docs/reference/gap-check-and-replay.md` (still marked "Outline draft for review"), `docs/reference/writing-an-oracle.md` (same draft note)
- Upstream: [github.com/TanStack/oracles](https://github.com/TanStack/oracles) (package lives in `packages/oracles`)
- npm registry `time` for `@tanstack/oracles`, `vitest`, `fast-check`, and the shared Vite/shadcn set (age gate = 3 days = 259200s; checked 2026-12-04T03:40:05Z / 9:10 AM IST)

## Goal

A one-screen **bug hunt** for a small TypeScript **shopping-cart** module. A side panel lists plain-English **rules** (oracle laws). **Run oracles** checks the current implementation with TanStack Oracles and shows, per rule, pass or fail, the **smallest failing input** when a law is violated, and a **mutation / gap** summary from `oracle-gaps`. **Fix** switches in a corrected implementation and the same checks go green. Everything runs locally with **no API keys**: `bun install && bun run dev`.

This is an **early-preview** of `@tanstack/oracles@0.0.1`. The cart bugs and the oracle files are **hand-authored fixtures**, not a live coding-agent exploration. Say that plainly on the desk and in the README.

## Verified package facts

### Name, versions, and the 3-day gate

- Official npm name: **`@tanstack/oracles`**. Repo: `TanStack/oracles` (directory `packages/oracles`). Homepage / blog as above.
- License: **MIT** (`LICENSE`: "Copyright (c) 2026-present Tanner Linsley").
- Engines: **`node: ">=20"`**.
- **No published version clears the 72h gate at plan time.** npm `time` (UTC and IST):

  | Version | Published (UTC) | IST | Clears the 72h gate (UTC) | IST |
  | --- | --- | --- | --- | --- |
  | `0.0.0-stage` (earliest) | 2026-12-03T17:32:45.315Z | 3 Dec 2026, 11:02:45 PM | 2026-12-06T17:32:45.315Z | **6 Dec 2026, 11:02:45 PM IST** |
  | `0.0.0` | 2026-12-03T17:34:53.401Z | 3 Dec 2026, 11:04:53 PM | 2026-12-06T17:34:53.401Z | 6 Dec 2026, 11:04:53 PM IST |
  | **`0.0.1`** (latest) | **2026-12-03T19:02:38.165Z** | **4 Dec 2026, 12:32:38 AM** | **2026-12-06T19:02:38.165Z** | **7 Dec 2026, 12:32:38 AM IST** |

- Waiting until the earliest npm install (`0.0.0-stage`) would block the build until **6 Dec 2026, 11:02:45 PM IST**. This plan **does not wait** and **does not weaken `bunfig.toml`**.
- **Chosen approach: vendor `@tanstack/oracles@0.0.1`** (latest published tarball) under `apps/oracle-bug-hunt/vendor/tanstack-oracles/`, then depend on it with a `file:` path. Why: the demo can be built now; bun install never fetches `@tanstack/oracles` from the registry (so the age gate is not weakened); the code is the official MIT 0.0.1 release, not a fork. After **7 Dec 2026, 12:32:38 AM IST**, a later change may replace the `file:` pin with npm `@tanstack/oracles@0.0.1` without touching `minimumReleaseAge`.
- Official tarball: `https://registry.npmjs.org/@tanstack/oracles/-/oracles-0.0.1.tgz`. npm `dist.integrity`: `sha512-oXfwt6sh9jbdlacoOJQ0lEyvwuIGXparZ9YBwwvIjsAIu9eNpBImGb4TI/kO7MwEJaFrqwHgHuKiPtqRCNFXCw==`. SHA-256 of the packed `.tgz` (checked 2026-12-04): `26072f54352c88d34e444ed050c786f7266913d21da87a3630b3abff9e83d8cf`. Unpack that tarball as-is (include `LICENSE`, `package.json`, `dist/`, `oracle-gaps/`, `README.md`). Do not edit the vendored sources.
- `package.json` must **not** list `"@tanstack/oracles": "0.0.1"` (or any other registry range) until that publish time has cleared 259200 seconds.

### Peer and tooling pins that already clear the gate

Peers of 0.0.1: **`vitest`: `^4.1.0 || ^5.0.0`**, **`fast-check`: `^4.0.0`**. The package also depends on `typescript-for-tanstack-oracles` (`npm:typescript@^5.9.2`), which `oracle-gaps` loads for the gap check.

Pin exact, age-compliant versions (do not use betas):

- **`vitest@5.1.2`** (published 2026-11-25T11:52:10.118Z). Newest *stable* that qualifies. `5.2.0-beta.1` also clears the gate — do not use it.
- **`fast-check@4.11.0`** (published 2026-11-21T22:44:30.307Z). `5.0.0-beta` also clears — do not use it.
- Resolve the alias to **`typescript@5.9.3`** (published 2025-09-30T21:19:38.784Z) if bun would otherwise pick a newer TypeScript that fails the gate. The app itself stays on the shared `typescript@5.8.3` pin for the Vite desk.
- `@fast-check/vitest` is a *devDependency of the library*, not a peer. Do not add it unless a real import requires it; if required, pin **`0.6.0`** (`0.6.1` is too new until 2026-12-04T22:55:14.519Z / 5 Dec 2026, 4:25 AM IST).

`oracleProperty` **registers Vitest tests**. The oracle files and `oracle-gaps` must run under **Vitest**, not `bun:test`. The desk can still be a Bun + Vite app that spawns those tools.

### Verified API (quoted from 0.0.1 types, README, and CLI help)

**Exports** (`package.json`):

- `"."` — ESM only: `dist/esm/index.js` + `index.d.ts`. Re-exports `oracle-property`, `oracle-config`, `oracle-failure-fidelity`, `oracle-replay-witness`.
- `"./route"` — ESM + CJS: `oracleFixedSeed`, `oracleRoute`, `oracleRouteOf` and type `OracleRoute`, for a browser or native module that only registers routes (loads none of the main entry's Node built-ins).
- `"./package.json"`.

**Main entry — write oracles with `oracleProperty`.** From `dist/esm/oracle-property.d.ts`:

```ts
oracleProperty({
  id: string,                    // stable id for failures, manifest, replay
  law: { statement, authority, limits },
  histories,                     // generated (fast-check Arbitrary), enumerated, or a fixed list
  model: (plan, trace) => expected,
  driver: (plan, observe) => void | Promise<void>,
  check: (plan, observations, expected) => Verdict,  // pass | violation
  owns?: readonly string[],      // literal list of literal "src/file.ts" or "src/file.ts#fn" strings
  calibrations?, timeout?, resolve?, label?, reached?, ...
})
```

Helpers: `pass`, `violation(...)`, `differs(checkpoint, law, actual, expected)` (chain with `??` and end with `pass`), `OracleViolation`, `OracleModelError`, `OracleDataError`, `useOracleClock`, `scheduleFrom`, `forwardCut`, `withinTurns`.

**Configuration** (`configureOracles({ envPrefix, registry, retiredVariables })`): call once before oracles run. Default env prefix is `ORACLE` (`ORACLE_SEED`, `ORACLE_PATH`, `ORACLE_PROPERTY`, …). `ORACLE_MANIFEST` and the `ORACLE_SEED` log tag stay fixed whatever the prefix.

**CLI bin:** **`oracle-gaps`** → `./oracle-gaps/index.mjs`.

```
oracle-gaps --package <dir> --source <src/x.ts,...>
  [--env-prefix <name>] [--daemon] [--ordinary] [--seed <n>] [--mutants <dir>]
  [--out <dir>] [--only <id,id>] [--diff-base <rev>] [--test-timeout <ms>]
  [--sample <n>] [--contexts <n>] [--pool threads|forks] [--config <file>]
  [--hang-limit <ms>] [--first-limit <ms>] [--mutant-limit <ms>]
oracle-gaps --stop-daemon --package <dir>
oracle-gaps --help
```

Defaults from `--help`: `--env-prefix ORACLE`; `--test-timeout 65000`; `--hang-limit 60000`; `--contexts` = machine parallelism minus 2, at most 16; `--pool threads`. `--first-limit` and `--mutant-limit` are retired (accepted, print a note, change nothing). Source and config paths are relative to `--package`.

Lines are prefixed `oracle-gaps: ` (`config`, `note`, `baseline`, `blocked`, `progress`, `gap`, `busy`, `done`). **Exit 0 means the check completed; gaps may remain** (`oracle-gaps: done completed, <n> gaps, report <path>`). Exit 2 = refused, 3 = internal error, 130/143 = stopped.

There is **no official "mutation score" field**. The report (`summary.md` / results) counts mutants **killed** by a law on a reproducible route and **gaps**. The desk may show those official counts and, if it shows a percentage, must label it as **derived** from them (for example killed / (killed + gaps) among judged mutants). Do not invent a library API named `mutationScore`.

`--ordinary` and `--sample` can keep a first demo run short. Prefer a tiny owned module so a full gap check still finishes in the walkthrough; if a full check is too slow, run a bounded `--sample` for the video and say so.

## Open questions (do not invent; isolate behind the adapter)

- Exact Vitest config Oracles 0.0.1 expects in a Bun monorepo app (the CLI "loads the Vitest config that Vitest discovers"). Prove it with a real `oracleProperty` file in this app; quote any error rather than guessing a config shape.
- How heavy a gap check is on the cloud agent's machine for this cart. Bound it; report the command and duration.
- Whether a derived kill/gap percentage is worth showing, or whether "N killed, M gaps" (the official wording) is enough. Prefer the official counts.
- Packed `writing-an-oracle.md` and `gap-check-and-replay.md` are still outline drafts; trust the typings, README, and `--help` over those outlines.
- After 7 Dec 2026, 12:32:38 AM IST: switching the `file:` pin to the npm release of `0.0.1`. Not this PR.

## Age-compliant pins (bunfig minimumReleaseAge = 259200)

**Feature library: vendored `@tanstack/oracles@0.0.1` via `file:./vendor/tanstack-oracles`.** Do not add a registry dependency on `@tanstack/oracles` until 2026-12-06T19:02:38.165Z is at least 259200 seconds old. Never set `minimumReleaseAge` below 259200, and do not pass bun flags that bypass it.

Peer / tooling pins: `vitest@5.1.2`, `fast-check@4.11.0`, and `typescript@5.9.3` only as the `typescript-for-tanstack-oracles` alias if required.

Reuse the shared Vite/shadcn set already in tree: `react@19.1.10`, `react-dom@19.1.10`, `vite@7.3.7`, `@vitejs/plugin-react@5.2.0`, `typescript@5.8.3` (app/desk), `tailwindcss@4.3.4`, `@tailwindcss/vite@4.3.4`, `@types/bun@1.4.4`, `@types/node@24.19.2`, `@types/react@19.1.13`, `@types/react-dom@19.1.9`, `zod@4.6.7`, `sonner@2.0.8`, `lucide-react@1.69.0` (`1.84.0`, published 2026-11-29T06:11:17Z, is the newest lucide that also clears the gate; **`1.85.0`** from 2026-12-01T06:14:13Z and later do **not**), `@base-ui/react@1.9.0`, `@fontsource-variable/geist@5.3.0`, `shadcn@4.23.0`, `class-variance-authority@0.7.1`, `cn@0.5.2`, `next-themes@0.4.6`, `tw-animate-css@1.4.0`, `eslint@9.36.0`, `@eslint/js@9.36.0`, `eslint-plugin-react-hooks@5.2.0`, `eslint-plugin-react-refresh@0.4.20`, `globals@16.4.0`, `typescript-eslint@8.44.0`.

Do not add Playwright unless its resolved version already clears the gate — `bun test` plus a real Vitest / `oracle-gaps` run are the required checks.

## Single-user MVP

In:

- **Shopping-cart module** (TypeScript) with a few **hidden edge-case bugs** in the default ("buggy") copy: for example coupon stacking, a free-item threshold that is off by one, quantity `0` / empty cart totals, or tax rounding. Keep it small enough that Oracles and `oracle-gaps` can finish during the walkthrough. A second **fixed** copy makes the same public API obey the laws. Label both as fixtures.
- **Rules panel**: each rule is the oracle law's `statement` in plain English (plus a short authority/limits line if useful). These are the hand-authored laws, not generated live by an agent.
- **Run oracles**: runs the real `oracleProperty` checks (via Vitest) against the current implementation. The panel shows pass/fail per rule. On a violation, show the **smallest failing input** (shrunk history / `OracleViolation` actual vs expected — whatever the library actually returns). After that (or in the same run if it stays fast), run **`oracle-gaps`** on the owned cart source and show official **killed** and **gaps** counts; if a percentage is shown, label it derived.
- **Fix**: switches the implementation to the corrected module and re-runs (or immediately shows a cached fixed-run if you precompute for capture). Laws should pass on the fixed copy. The button does not call a model or an API.
- **Mode banner**: `bun install && bun run dev`, **early preview** of `@tanstack/oracles@0.0.1` (vendored; npm release is younger than 72 hours), MIT license, "no API key", "hand-authored fixture cart and oracles — not a live agent session."
- **Run:** `cd apps/oracle-bug-hunt && bun install && bun run dev`.
- The cloud agent appends **one row** to the root README Demos table and includes at least one screenshot **and** one video of the running desk (rules visible, Run oracles on the buggy cart with a failing rule and a smallest input, mutation/gap counts, Fix, then passing checks). Video must be mp4 **h264 / yuv420p**.

Out: installing `@tanstack/oracles` from the npm registry, weakening `bunfig`, a live coding-agent oracle writer, downloading skills from GitHub at runtime as the required path, other languages, a general-purpose test IDE, Playwright e2e unless a gate-clear version is already in tree, deployment, official claims that Oracles "found bugs in every repo" as this desk's result, inventing a `mutationScore` API.

## Architecture

```
Vite + React + shadcn desk
  RulesPanel + ResultList (pass/fail, smallest input)
  GapSummary (killed / gaps, derived % if shown)
  Run oracles + Fix
    ──▶ POST /api/oracles/run     current implementation: buggy | fixed
       ◀── JSON OracleRunView

server/
  run-oracles.ts      spawn Vitest on the oracle files for this implementation
  run-gaps.ts         spawn vendored oracle-gaps; parse summary / results.json
  env.ts              timeouts, DEMO=1

oracles/              hand-authored oracleProperty files (Vitest)
cart/
  buggy.ts            fixture with hidden edge-case bugs
  fixed.ts            corrected implementation, same API
  types.ts

vendor/tanstack-oracles/   unpacked official @tanstack/oracles@0.0.1 tarball

Do not commit secrets (none are required).
```

The browser never loads Vitest or `oracle-gaps`. The server spawns them against a package directory that contains the selected cart file and the oracle files. `owns` in `oracleProperty` must be a **literal array of literal strings** pointing at that owned source.

## Stack (one line each)

- **Bun**: repo standard; `bun install && bun run dev`.
- **Vite + React + TS** (`bunx create-vite`, skip install, write `bunfig.toml` before `bun install`): one-screen desk, fast capture.
- **shadcn/ui minimalist + Tailwind**: Card, Badge, Button, ScrollArea, Tooltip, Sonner on demand.
- **Vendored `@tanstack/oracles@0.0.1`**: `oracleProperty`, `configureOracles`, `pass` / `differs` / `violation`, and the `oracle-gaps` CLI.
- **`vitest@5.1.2` + `fast-check@4.11.0`**: required peers; Vitest is the oracle runner.
- **zod**: request/response validation.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install), write `bunfig.toml` with `minimumReleaseAge = 259200` **before** any install, unpack the official `0.0.1` tarball into `vendor/tanstack-oracles`, add `"@tanstack/oracles": "file:./vendor/tanstack-oracles"` plus the peer pins, prove `bun install` does **not** fetch `@tanstack/oracles` from the registry and `bun run build` works.
2. Author the buggy and fixed cart modules and two or more `oracleProperty` laws (plain-English `law.statement`, independent `model`, `driver`, `check`, literal `owns`). Prove with **real Vitest**: the buggy module fails at least one law and exposes a shrunk / smallest failing input; the fixed module passes those laws. Calibrations welcome if they stay small.
3. Wire `oracle-gaps --package … --source …` and parse official killed / gaps counts (and the report path). Add a timeout. Tests should run the CLI on the fixture (bounded `--sample` or a tiny owned file) and assert the parsed shape, not a mocked score.
4. Build the desk: rules panel, Run oracles, fail + smallest input, gap summary, Fix, early-preview banner. `DEMO=1` may auto-advance the walkthrough for capture; the results must still come from the real library and CLI (a precomputed fixture trace is acceptable only if a test also runs the real tools).
5. Validate `bun test` (and the Vitest oracle run), `bun run build`; capture a screenshot and a video (mp4 h264/yuv420p) of Run oracles on the buggy cart, a failing rule with a smallest input, gap counts, then Fix and passing checks. Label the capture as an early-preview fixture demo.

## Build constraints (cloud agent)

- Touch **only** `apps/oracle-bug-hunt/` plus **one** new row in the root README Demos table. Do not edit other apps, skills, or tracker files. Never create a new repo.
- Open **one PR** against `https://github.com/AseemWangoo/x-bookmark-demos` (this repo). The PR body must include at least **one screenshot AND one video** (mp4 h264/yuv420p) of the running app exercising the flow above.
- `bun install`, `bun test`, and `bun run build` must pass cleanly. Do not weaken `bunfig.toml` `minimumReleaseAge = 259200`. Do not add `@tanstack/oracles` as a registry dependency. Do not bump `lucide-react` to `1.85.0` or later until those publish dates clear the gate.
- Honest labelling: early preview of `@tanstack/oracles@0.0.1`, vendored because the npm release is younger than 72 hours; fixture cart and hand-authored oracles; no API keys; mutation figures are official gap-report counts (any percentage is derived).

## Deferred

Installing `@tanstack/oracles` from npm until 0.0.1 clears the age gate (7 Dec 2026, 12:32:38 AM IST), a live agent-written oracle, the GitHub explore-skill workflow as the required demo path, other languages, Turbo-scale gap campaigns, Playwright e2e unless a gate-clear version is already in tree, deployment, claiming this desk found bugs in "100 repositories."

## Post notes

Honest framing: a shopping-cart bug hunt on an **early preview** of **TanStack Oracles** (`@tanstack/oracles@0.0.1`, vendored). Run oracles against fixture laws, see a shrinking counterexample, then Fix the cart. No API key. Do not imply a live coding agent wrote the oracles, and do not treat derived gap percentages as an official library score. Reconfirm handles at post time (tracker source is [@tan_stack](https://x.com/tan_stack/status/2128576101886918883); blog author Kyle Mathews / @KyleAMathews). Tag at most three verified handles.
