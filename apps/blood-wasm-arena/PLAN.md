# Blood WASM Arena: PLAN

Sources (read 1 Jan 2027, ~10:25–10:40 AM IST):

- Source post: https://x.com/kitlangton/status/2137776063476601055 by @kitlangton (Kit Langton, id `1189403228766556160`, verified blue), posted 2026-12-29T05:01:46Z (10:31 AM IST). The post is about **switchblade**, "a little cross-platform launcher, written in blood", with a 20 s video. It is not a Blood language announcement.
- @blood_lang checked with the X API on 1 Jan 2027: id `2119190456341041152`, name "BLOOD", bio "I'm a programming language.", **verified: true, verified_type: blue**, created 2026-11-07T22:11:19Z (8 Nov 2026, 3:41 AM IST), 32,419 followers. @anomalyco: id `18323344`, verified_type business.
- Repo: https://github.com/anomalyco/blood, MIT, default branch `dev`, created 2026-12-12, 32,976 stars when checked. Bundled `LICENSE`: MIT, Copyright (c) 2026 Anomaly.
- Releases: v0.0.19 (22 Dec 2026) through **v0.0.30** (1 Jan 2027). The scout's 0.0.29 is no longer the latest.
- Bundled guide `share/guide/ffi.md` in the v0.0.30 tarball (wasm targets, ABI, `blood_alloc`/`blood_free`).
- Firecrawl's Blood port: https://github.com/firecrawl/firecrawl-blood. Its README calls it "a personal experiment, not an official release" and reports its own benchmark numbers (for example a local crawl replay of 2.84 s for Rust Local vs 0.26 s for the Blood build, and 10,993 vs 980 pages/s on saved pages). The "11x faster than Rust" line is a **publisher claim**; nothing here measured it.
- Earlier scouting notes: `/workspace/blood-research/`. Planning experiments (outside the repo): `/workspace/blood-arena-research/`.

## Goal

A one-screen Bun web app that runs one task twice **in the browser**: parse an HTML page into its words and links, once with a Blood module compiled to WebAssembly and once with plain JavaScript. It shows measured timings for both (several runs, median), the `.wasm` size, and the Blood and JS source side by side, and checks that both give identical output on the same input. It starts with `bun install && bun run dev` and needs no Blood toolchain, because the prebuilt `.wasm` is committed.

## Architecture decision: browser WebAssembly (verified)

Blood v0.0.30 builds the extractor with `--target wasm32-unknown-unknown --emit cdylib` into a **plain WebAssembly module with zero imports**. It is not WASI and needs no JS glue file. It instantiated with `WebAssembly.instantiate(module, {})` in Bun 1.4.4 and in headless Google Chrome 157.0.8103.78. The CLI fallback is not needed.

## Verified facts (measured on this box, 1 Jan 2027)

Machine: Debian 13 (trixie), Linux x86-64 KVM VM, 8 vCPU Intel Xeon, Bun 1.4.4, headless Google Chrome 157.0.8103.78, Debian clang 19.1.7 and LLD (wasm-ld) 19.1.7.

### Toolchain

- Latest release **v0.0.30**, published **2027-01-01T02:42:17Z (8:12 AM IST)**, built from commit `c28f09053cb2fdabfd3bd6ee6aa8222ad3614309`.
- Asset `blood-0.0.30-linux-x86_64.tar.gz`, 136,224,757 bytes, **sha256 `634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab`**. This matches the release `SHA256SUMS.txt` and the GitHub asset digest. URL: https://github.com/anomalyco/blood/releases/download/v0.0.30/blood-0.0.30-linux-x86_64.tar.gz
- Other v0.0.30 assets: linux-arm64 `db755c91…a387`, macos-arm64 `302e8fa1…07ed`, windows-x86_64 zip `cd2afe5a…dbec`.
- Previous release v0.0.29, published 2026-12-31T20:45:43Z (2:15 AM IST, 1 Jan), linux-x86_64 sha256 `9b79537d…1083`.
- The tarball has no top-level directory (`blood`, `blood-dev`, `std-store/`, `share/`, licenses). Extracted it is about 246 MB; `blood` itself is 50,794,528 bytes. `blood --version` prints `blood 0.0.30 (#b47e811c, store vintage #0a10e4f8)`.
- **Wasm builds need Clang 16+ and `wasm-ld` (package `lld`).** The first build failed with "could not start clang" until `clang` and `lld` were installed. The README lists the same requirement.
- Blood is a GitHub release binary, not an npm package, so the npm age gate does not apply to it. Pin the version and sha256. Do not vendor the 136 MB tarball or the extracted toolchain.

### Install steps (verified)

```sh
curl -fsSL -o blood-0.0.30-linux-x86_64.tar.gz https://github.com/anomalyco/blood/releases/download/v0.0.30/blood-0.0.30-linux-x86_64.tar.gz
echo "634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab  blood-0.0.30-linux-x86_64.tar.gz" | sha256sum -c -
mkdir -p blood-0.0.30 && tar -xzf blood-0.0.30-linux-x86_64.tar.gz -C blood-0.0.30
./blood-0.0.30/blood --version   # blood 0.0.30 (#b47e811c, store vintage #0a10e4f8)
# Debian/Ubuntu, if missing: apt-get install -y clang lld
```

### Building the extractor

- Package layout: `blood/htmlx/package.blood` and `blood/htmlx/lib.blood`. Because the package names the C symbol `extract`, `package.blood` must declare it:

```
Package {
    name: "htmlx"
    version: "0.1.0"
    ffi: Ffi { symbols: ["extract"] }
}
```

- Build: `blood build . --target wasm32-unknown-unknown --emit cdylib --release -o htmlx.wasm` prints `ok: built htmlx -> htmlx.wasm`.
- Result: **25,677 bytes**, sha256 `9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811`, 10,877 bytes gzip -9.
- `--release --opt z` gives 21,531 bytes (sha256 `eebea204…ebe95`) with the same outputs on all 11 pages. The demo uses the plain `--release` build and may show the `--opt z` size as a note.
- Exports: `memory`, `__wasm_call_ctors`, `blood_alloc`, `blood_free`, `__blood_last_trap_ptr`, `extract`. Imports: none.

### Boundary (strings and bytes)

- Instantiate with an empty import object. Call `__wasm_call_ctors()` once if it is exported.
- Input: UTF-8 bytes of the HTML. `inp = blood_alloc(len, 16) >>> 0`, then copy the bytes into `new Uint8Array(memory.buffer, inp, len)`.
- Output: `out = blood_alloc(cap, 16) >>> 0`, then `r = extract(inp, len, out, cap) >>> 0`. If `r & 0x80000000`, the buffer was too small and `r & 0x7fffffff` is the needed size; free `out`, allocate that size and retry. Otherwise the first `r` bytes at `out` are the UTF-8 result.
- Free both buffers with `blood_free(p, n)`. Re-read `memory.buffer` after any call that may grow memory.
- The export is `extract(s: [u8], mut out: [u8]) -> u32`, so the wasm signature is `(i32, i32, i32, i32) -> i32`.

### Task definition (same in Blood and JS)

- Output text: `W <n>\n`, then n words one per line, then `L <m>\n`, then m links one per line.
- Words are maximal runs of ASCII letters, digits, or bytes >= 128. ASCII `A–Z` is lowercased; non-ASCII bytes are kept as they are.
- Tags separate words. Comments `<!-- -->`, `<!…>` and `<?…>` are skipped. The contents of `<script>` and `<style>` are skipped up to the matching close tag.
- `href` on `<a …>` is collected when double-quoted, single-quoted or unquoted, and is entity-decoded.
- Entities decoded: `&amp; &lt; &gt; &quot; &apos; &nbsp;`, plus decimal and hex numeric references. Invalid or unknown entities stay as `&`. A `<` that does not start a tag is text.
- This is a small tokenizer, not an HTML5 parser. Say so in the UI.

### Output parity

- A plain JS port of the same algorithm (`js/extract.js` in the planning experiments) was compared with the Blood wasm output.
- **Identical on 12 pages**: example.com (577 B), rust-lang.org (18,595 B), Hacker News (32,241 B), MDN WebAssembly (176,310 B), blood-lang.org (190,920 B), Wikipedia "WebAssembly" (665,317 B), four small fixture pages from `apps/bloodwright-agent-diff/fixture/shop/`, and a hand-written sample. Also identical on 6 edge cases: empty input, plain text with entities, odd attribute quoting and unclosed tags, comments/doctype/entities, invalid UTF-8, and non-ASCII text.
- Same result in Bun 1.4.4 and in headless Chrome 157.

### Rough timings (planning prototype, one machine)

Method: 3 warm-up batches, then 15 measured batches; each batch repeats the call enough times to span well over the timer resolution; the median is reported per call. Blood timing includes copying input into wasm memory, the call, copying the output out and decoding it to a JS string. JS timing is the JS function on the same decoded string, including its own UTF-8 encoding. These are prototype numbers from `/workspace/blood-arena-research/`; the app must measure its own in the user's browser and show those.

| Page | Bytes | Chrome: Blood ms | Chrome: JS ms | Bun: Blood ms | Bun: JS ms |
|---|---|---|---|---|---|
| sample | 250 | 0.0032 | 0.0079 | 0.0028 | 0.0055 |
| shop index | 755 | 0.0054 | 0.0145 | 0.0046 | 0.0071 |
| rust-lang.org | 18,595 | 0.108 | 0.374 | 0.107 | 0.222 |
| Hacker News | 32,241 | 0.208 | 0.550 | 0.199 | 0.467 |
| MDN WebAssembly | 176,310 | 0.780 | 2.400 | 0.759 | 1.274 |
| blood-lang.org | 190,920 | 1.000 | 3.200 | 0.986 | 2.183 |
| Wikipedia WebAssembly | 665,317 | 2.800 | 11.050 | 2.658 | 5.630 |

- In this prototype the Blood wasm median was lower than this JS port's median on every page: about 2.4–4.0× in Chrome and 1.5–2.4× in Bun. That compares one Blood build with one straightforward JS port. It is not a general result about Blood vs JavaScript, and a tuned JS version could narrow or reverse it.
- Instantiation (compile + instantiate) took about 4–10 ms in Chrome and about 0.5 ms in Bun.
- The demo must show whatever it measures, including if JS wins on some input.

### Reproducible rebuild

- Rebuilt four times, including from a different directory: sha256 `9816805a…c6c811` every time.
- The planning commit adds `scripts/rebuild-wasm.sh`, the Blood sources `blood/htmlx/package.blood` and `blood/htmlx/lib.blood`, the prebuilt `public/htmlx.wasm`, and a `.gitignore` for `.blood-toolchain/`. The script downloads the pinned tarball into `.blood-toolchain/` (or `$BLOOD_CACHE_DIR`), checks the sha256, extracts it, builds in a temp dir, and with `--check` compares the result with `public/htmlx.wasm`. Run inside the repo after the planning commit, `--check` printed `committed public/htmlx.wasm matches the rebuild`. It exits 1 on a mismatch (tested by altering one byte). The build keeps these files and does not need to rewrite the extractor.
- Reproducibility was checked only with Blood 0.0.30 and clang/lld 19.1.7 on Linux x86-64. If another clang produces different bytes, commit the rebuild from the pinned toolchain and document the difference and the clang version in the README.

## Supply chain

- `apps/blood-wasm-arena/bunfig.toml` must contain `[install] minimumReleaseAge = 259200` before the first install. Keep it.
- npm publish times checked 1 Jan 2027, 10:38 AM IST. Every planned pin is older than 72 h:

| Package | Pin | Published (IST) | Latest | Latest published (IST) |
|---|---|---|---|---|
| @fontsource-variable/geist | 5.3.1 | 2026-12-06 18:53 | 6.0.2 | 2026-12-30 20:57 (**37.7 h old, off limits**) |
| @tailwindcss/vite | 4.3.4 | 2026-11-03 03:00 | 4.3.5 | 2026-11-06 20:46 |
| class-variance-authority | 0.7.1 | 2024-11-26 13:50 | 0.7.1 | same |
| cn | 0.5.2 | 2026-11-02 13:32 | 0.5.2 | same |
| lucide-react | 1.94.0 | 2026-12-17 11:41 | 1.98.0 | 2026-12-31 11:43 (**22.9 h old, off limits**) |
| radix-ui | 1.9.1 | 2026-12-18 05:01 | 1.10.1 | 2026-12-27 09:28 |
| react | 19.1.10 | 2026-10-14 22:24 | 19.3.1 | 2026-10-14 22:17 |
| react-dom | 19.1.10 | 2026-10-14 22:25 | 19.3.1 | 2026-10-14 22:19 |
| shadcn | 4.24.1 | 2026-12-04 17:39 | 4.24.1 | same |
| tailwindcss | 4.3.4 | 2026-11-03 03:00 | 4.3.5 | 2026-11-06 20:46 |
| tw-animate-css | 1.5.0 | 2026-12-15 13:37 | 1.5.0 | same |
| zod | 4.6.7 | 2026-10-12 21:59 | 4.6.7 | same |
| @types/bun | 1.4.4 | 2026-10-23 05:39 | 1.5.0 | 2026-12-19 05:36 |
| @types/node | 24.19.2 | 2026-10-10 00:14 | 26.6.12 | 2026-12-10 17:08 |
| @types/react | 19.1.13 | 2025-09-13 00:07 | 19.3.4 | 2026-12-14 22:12 |
| @types/react-dom | 19.1.9 | 2025-08-28 17:32 | 19.3.0 | 2026-09-09 23:37 |
| @vitejs/plugin-react | 5.2.0 | 2026-03-12 19:57 | 6.4.0 | 2026-12-22 15:50 |
| oxlint | 1.16.0 | 2025-09-17 00:44 | 1.100.0 | 2026-12-28 15:39 |
| playwright | 1.66.1 | 2026-12-18 05:13 | 1.66.1 | same |
| typescript | 5.8.3 | 2025-04-05 05:47 | 7.1.2 | 2026-12-18 02:37 |
| vite | 7.3.7 | 2026-10-06 10:41 | 8.4.6 | 2026-12-24 10:45 |

- Pin every dependency exactly (no `^` or `~`). Reuse the pins above from `apps/bleed-agent-canvas`. Do not use `@fontsource-variable/geist` 6.0.2 or `lucide-react` 1.98.0.
- No syntax-highlighting dependency is needed; plain `<pre>` blocks are enough.
- Do not vendor the Blood toolchain. The committed `.wasm` is about 26 KB, which is fine.

## Honest design

- Timings shown in the app are measured live in the visitor's browser. Label them "Measured in this browser" and show the user agent, run count and median. Any timing written in the README must name the machine and browser, for example "planning box: Debian 13 x86-64 VM, 8 vCPU Intel Xeon, headless Chrome 157".
- Do not claim Blood is faster than JavaScript, Rust or anything else unless the demo measured it in that run. If Blood's median is lower, say "Blood wasm median was lower than this JS implementation on this input, in this browser". If JS wins, show that plainly.
- Publisher claims go in a separate "Publisher claims (not measured here)" note: Blood README "A stupidly fast language for building anything" and "benchmark module is 25% to 27% smaller than the Rust version after gzip"; Firecrawl's Blood port speed claims, including "11x faster than Rust".
- Show the pinned Blood version `v0.0.30` and the `.wasm` sha256. Say the extractor is a small tokenizer, not an HTML5 parser.
- Credit "Blood by Anomaly, MIT." Say the demo is unofficial and not affiliated with Anomaly.

## Single-user MVP

In:

- Sample picker (bundled HTML samples of different sizes, for example small fixture, Hacker News, MDN, Wikipedia) and a paste/upload box for custom HTML.
- Run button: runs Blood wasm and JS on the same input, several runs each (default 15 measured after warm-up, batched for small inputs), and shows median, min and max for each, plus a clear "identical output" / "outputs differ" check.
- Result view: word count, link count, and the words and links (scrollable).
- `.wasm` size in bytes, and gzip size if computed.
- Blood source and JS source side by side.
- Measurement note: browser user agent, method, and what each timing includes.
- README and one root README Demos row.

Out: a real HTML5 parser, server-side runs, fetching arbitrary URLs (CORS), native Blood builds, WASI, comparing with Rust, deployment.

## Architecture

```
apps/blood-wasm-arena/
  PLAN.md
  bunfig.toml              [install] minimumReleaseAge = 259200
  blood/htmlx/             package.blood, lib.blood (Blood source, committed)
  public/htmlx.wasm        prebuilt, committed
  public/samples/*.html    bundled inputs
  src/wasm/load.ts         instantiate, blood_alloc/blood_free marshalling
  src/extract/extract.js   plain JS implementation
  src/bench/               warm-up, batches, median
  src/components/          arena UI
  scripts/rebuild-wasm.sh  pinned, checksum-verified rebuild (--check compares)
  tests/                   cold-safe unit tests
```

- All extraction and timing runs in the browser. A static Vite dev server is enough; no API and no keys.

## Stack (one line each)

- **Bun + Vite + React + TS**: repo standard; reuse the pins from `apps/bleed-agent-canvas`.
- **shadcn/ui, minimalist preset**: button, badge, tabs, select, textarea, card on demand.
- **Blood v0.0.30 Linux x86-64**, downloaded and sha256-checked only by the rebuild script; not needed to run the demo.
- **Browser WebAssembly**: the committed module loads with no imports.
- **Playwright 1.66.1** (dev): screenshots and video capture only, not used by tests.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install); write `bunfig.toml` with `minimumReleaseAge = 259200`; then `bun install`.
2. Add `blood/htmlx/` from the verified prototype, `scripts/rebuild-wasm.sh`, and commit `public/htmlx.wasm`; confirm `--check` passes.
3. Browser loader and marshalling; JS extractor; parity check on all samples.
4. Benchmark runner (warm-up, batches, median/min/max) and results UI with the identical-output check.
5. Side-by-side sources, wasm size, measurement note, publisher-claims note, credits.
6. Tests, README, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout the first `bun install && bun test` passes. **No test may run a build, start the dev server, invoke `blood`, launch Chrome or use the network, under the default 5 s timeout.**
- Cover: pinned Blood version, URL and tarball sha256 constants in the rebuild script; the committed `public/htmlx.wasm` sha256 and size, and that it is a wasm module with zero imports (parse the import section, no instantiation needed); JS extractor on small fixtures including entities, links, script/style skipping and Unicode; output format; median helper; bunfig has `minimumReleaseAge = 259200`; no key-like strings.

## Acceptance criteria (cloud agent)

- `cd apps/blood-wasm-arena && bun install && bun run dev` works with no Blood toolchain installed, and the page runs both implementations in the browser.
- Blood wasm and JS outputs are identical on every bundled sample and on pasted HTML.
- `scripts/rebuild-wasm.sh --check` reproduces the committed `.wasm`, or the difference is documented.
- Timings are labeled as measured in the browser; no unmeasured speed claims; publisher claims labeled.
- Fresh worktree: delete `dist/` and `node_modules/`, run `bun install && bun test` first; repeat at least 3 times; all pass under 5 s. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch only `apps/blood-wasm-arena/` plus one root README Demos row. Branch from latest main and rebase before opening the PR. Never create a new repo. Open exactly one PR with at least one screenshot and at least one mp4 (h264/yuv420p). No API keys in the repo. Keep `minimumReleaseAge = 259200`.

## Risks

- Pre-alpha: Blood changes often (12 releases from 22 Dec 2026 to 1 Jan 2027) with no backward compatibility before 1.0. Pin v0.0.30 and its sha256.
- Rebuilding needs GitHub download access plus clang and lld. Running the demo does not.
- Different clang versions may produce different `.wasm` bytes. Document any difference.
- Browser timer resolution and background load add noise; batch small inputs and report medians.
- The JS port is one straightforward implementation; results say nothing general about JavaScript performance.
- Blood traps make an instance unusable afterwards (bundled ffi guide). Discard and re-instantiate on a trap, and show an error.

## Deferred

`--opt z` build toggle, native Blood CLI comparison, WASI build, comparison with a Rust wasm build, fetching live URLs through a server proxy, switching to a newer Blood release, deployment.

## Post notes

Honest framing: a real Blood module compiled to browser WebAssembly extracts words and links from HTML next to a plain JS version of the same algorithm, with timings measured in the visitor's browser and an identical-output check. In the planning prototype on one machine, the Blood wasm median was lower than this JS port, which is a measurement, not a general claim. Publisher speed claims stay labeled as publisher claims. Credit Anomaly; MIT.
