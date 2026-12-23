# Geist Mono Highlight Lab: PLAN

Sources (read 2026-12-23, ~11:10 AM IST):

- Launch post: https://x.com/shuding/status/2135014212271550877 (Shu, @shuding, X id 517723461, bio "@vercel"; Mon 21 Dec 2026, 14:07:09 UTC = 7:37 PM IST)
- Live site: https://geist-mono-highlight.vercel.app/ (plus its `style.css`, `demo.js`)
- Font downloads: https://geist-mono-highlight.vercel.app/GeistMonoHighlight.woff2, `/GeistMonoHighlight-Blend.woff2`, `/GeistMonoHighlight.ttf`, and plain `/assets/GeistMono-Regular.woff2`
- Font license: https://geist-mono-highlight.vercel.app/OFL.txt (same text as https://raw.githubusercontent.com/vercel/geist-font/main/LICENSE.txt)
- Model license: https://geist-mono-highlight.vercel.app/LICENSE-gpu-lexer.txt
- gpu-lexer site: https://gpu-lexer.vercel.app/ and https://github.com/vercel-labs/gpu-lexer (MIT)
- fontTools 4.69.1 inspection of all four font files; headless Chrome 157 render of a native `<textarea>`

## Goal

A one-screen lab for **Geist Mono Highlight**: a live, native `<textarea>` whose syntax colors come **only from the font** (no JS tokenizer, no highlighting library, no spans). The user toggles between Geist Mono Highlight and plain Geist Mono, moves THME (theme, including fractional values through the Blend font) and DPTH (depth) sliders, switches the light/dark palette, tries presets in TypeScript, Python, Rust, SQL, Bash and JSON plus a prose stress test, and copies the CSS. No API keys, no network calls at runtime.

## Verified facts

### What it is

- Launch post: "Geist Mono Highlight: an experimental color font that highlights the code. Language-agnostic, 6 themes, no JavaScript, works everywhere (*with OpenType). Based on Geist Mono and GPU Lexer."
- Site: "A language-agnostic color font based on Geist Mono and gpu-lexer. Add syntax highlighting to a `<textarea>` with just CSS. No JavaScript or extra markup required." "Built by Shu" (links to @shuding).
- How it works (site): a compressed version of gpu-lexer is built into Geist Mono. "The browser runs this model on the CPU, not the GPU, as it shapes text with OpenType. No WebGPU access is needed." The font groups characters into words and looks in both directions. "There's no dictionary or language grammar."
- gpu-lexer (its own site): "24.7KB language-agnostic WebGPU syntax highlighter", by "Shu Ding at Vercel Labs". It calls itself "an experiment, not a grammar-equivalent highlighter". Its 90.19% figure is agreement with Shiki on held-out labels, which the site says is "not objective correctness". Do not quote it as accuracy of this font.

### Font files (fontTools)

| File | Size | COLR | Notes |
| ---- | ---- | ---- | ----- |
| `GeistMonoHighlight.woff2` (standard) | 857,216 B | **v0** | "uses the nearest preset and is recommended for Safari" (site) |
| `GeistMonoHighlight-Blend.woff2` | 875,356 B | **v1** | fractional THME such as 1.5; "in browsers with COLRv1 support" |
| `GeistMonoHighlight.ttf` | 6,601,704 B | **v1** | decompressed tables are identical to the Blend WOFF2 (only COLR and head differ from the standard WOFF2) |
| `assets/GeistMono-Regular.woff2` (plain) | 50,460 B | none | Geist Mono 1.900, same OFL notice |

sha256: standard `2fcf2ab4…797cb4`, Blend `88b7cdae…2ac04`, TTF `c615ddc5…4ab8`, plain `411d3d78…e76e2`.

- **fvar** (all three Highlight files): `THME` "Syntax theme" min 0, **default 1**, max 6. `DPTH` "Syntax depth" min 0, default 0, max 100.
- **Named instances / STAT values:** 0 Off, 1 Vercel, 2 Dracula, 3 One Dark, 4 Monokai, 5 Tokyo Night, 6 Mono.
- **CPAL v1:** 2 palettes × 48 entries. Palette 0 is flagged for light backgrounds, palette 1 for dark backgrounds.
- Name table: family "Geist Mono Highlight", Version 1.000; copyright "Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font.git)"; license field names the SIL OFL 1.1. `fsType` 0 (installable).
- GSUB has `rlig` and `ss01` with 3,603 lookups; GPOS has `kern` (129 lookups); 49,563 glyphs. The `kern` feature is why the site sets `font-kerning: none`.

### CSS (site's recommended snippet)

```css
@font-face {
  font-family: "Geist Mono Highlight";
  src: url("./GeistMonoHighlight.woff2") format("woff2");
}
pre, code, textarea {
  font-family: "Geist Mono Highlight", monospace;
  font-kerning: none;
  font-variation-settings: "THME" 1, "DPTH" 100;
  font-palette: light;
}
```

- Site: choose a theme with THME (1–6), or 0 to turn color off. DPTH 0 to 100 "vary the weight of each syntax role"; "Try THME 0 with DPTH 100 for weight alone."
- "Choose a light or dark palette with `font-palette`, or override individual colors with `@font-palette-values`."

### Rendered check (headless Chrome 157, native textarea)

- Standard and Blend WOFF2 at THME 1 color keywords, strings, comments and numbers in the textarea.
- **Standard WOFF2 at THME 1.5 renders exactly the THME 2 (Dracula) colors**, i.e. it snaps to the nearest preset. **Blend WOFF2 at THME 1.5 renders in-between colors**, and the TTF matches Blend.
- Blend at THME 4 with `font-palette: dark` on a dark background renders Monokai colors.
- THME 0 with DPTH 100 shows no chromatic pixels, only heavier/lighter glyphs.
- Prose: in "Please return the class notes from the meeting. We will import the data later, if the price is right.", the words "return", "from" and "import" were colored as keywords.
- `@font-palette-values --custom { base-palette: 0; override-colors: 0 #ff0000, 3 #00aa00; }` changed the rendered colors.

### Limitations (site)

- "Highlighting is approximate. The compressed model can mistake words in prose for keywords or miss real keywords. The colors don't tell you whether your code is valid."
- "Line breaks affect context. While you edit, the browser can split the text at each visible line, which changes the colors." The site's cross-line read-only preview uses JavaScript for layout and has limits (8,192 characters, 160 rows, 252 characters per line).
- The site also has an experimental, unofficial Slack launcher. It is out of scope; it opens a debugging connection with full access to a Slack session.

## Licenses and vendoring

- **Font license (`OFL.txt`): SIL Open Font License 1.1**, "Copyright (c) 2023 Vercel, in collaboration with basement.studio". OFL lets the fonts be "bundled, embedded, redistributed and/or sold with any software, provided that each copy contains the above copyright notice and this license". They may not be sold by themselves, and modified versions may not use a Reserved Font Name (none is declared).
- **Model license (`LICENSE-gpu-lexer.txt`): MIT**, "Copyright (c) 2026 Shu Ding". Redistribution is allowed if the copyright notice and permission notice are included.
- **Conclusion: redistributing the fonts in this repo is allowed.** Vendor them unmodified under `apps/geist-mono-highlight-lab/public/fonts/` together with both license files, and add a `public/fonts/LICENSES.md` that maps each file to its license and records the source URL and sha256. No install-time or dev-time fetch is needed, so `bun install && bun run dev` works offline and `bun.lock` stays deterministic.
- Vendor: `GeistMonoHighlight.woff2`, `GeistMonoHighlight-Blend.woff2`, `GeistMono-Regular.woff2` (plain, for the comparison toggle), `OFL.txt`, `LICENSE-gpu-lexer.txt`. Skip the 6.6 MB TTF: it is the desktop/Slack install format and duplicates Blend.
- Do not subset, rename or otherwise modify the font files. Preset code samples are written for this demo; record "Generated for this demo, CC0" in the app README.

## Discrepancies from the brief

1. **THME default is 1 (Vercel), not 0.** fvar default is 1 in all three Highlight files. DPTH default 0 is confirmed.
2. **The standard WOFF2 is COLR v0.** Only the Blend WOFF2 and the TTF are COLRv1.
3. **The TTF is the COLRv1 (blending) build**, not the standard one: its tables match the decompressed Blend WOFF2.
4. Everything else matched: CSS-only with no JS or tokenizer; the three Highlight downloads; THME 0 off and 1–6 Vercel, Dracula, One Dark, Monokai, Tokyo Night, Mono; DPTH 0–100 default 0; `font-palette` light/dark and `@font-palette-values`; the recommended CSS; approximate highlighting; line breaks change context; both license links.

## Honest design

- Say plainly, near the editor: **"Approximate highlighting by the font itself: a compressed gpu-lexer model inside Geist Mono. No JavaScript tokenizer runs here. Words in prose can be colored as keywords, real keywords can be missed, and colors change with line breaks. Colors do not mean the code is valid."**
- The prose tab is labeled **"Prose stress test: shows where the model misreads ordinary words"**. Do not present mistakes there as bugs in the demo, and do not hide them.
- Credit: **"Font and lexer by Shu Ding (Vercel), based on Geist Mono and gpu-lexer."** with links to the live site, the launch post and both licenses. Add **"Unofficial demo, not affiliated with or endorsed by Shu Ding or Vercel."**
- When the fractional THME slider is used with the standard font selected, say that the standard WOFF2 snaps to the nearest preset and that Blend is needed for fractional themes. Default to the Blend font in browsers that support COLRv1 (`CSS.supports("font-palette", "dark")` is a reasonable proxy), and fall back to the standard font with a visible note.
- If the font fails to load, show "Highlight font unavailable, showing plain text". Never fake colors with JS spans.
- No accuracy percentages, speed claims or "works everywhere" claims in the UI.

## Single-user MVP

In:

- Header: title, run command `cd apps/geist-mono-highlight-lab && bun install && bun run dev`, credit and non-affiliation line.
- Editor: one native `<textarea>` (editable, monospace, `font-kerning: none`, `spellcheck=false`, `tab-size: 2`) showing the selected preset. All color comes from the font.
- Toggle: **Geist Mono Highlight** vs **plain Geist Mono** (same text, same size, so the comparison is fair).
- Font choice: Blend (default where COLRv1 is supported) vs standard WOFF2, with the snapping note above.
- THME slider 0–6 with step 0.1 on Blend (step 1 on standard), with preset buttons Off, Vercel, Dracula, One Dark, Monokai, Tokyo Night, Mono.
- DPTH slider 0–100 (default 100 to match the recommended CSS; the font default is 0).
- Palette switch: light / dark (also switches the page background so dark palette colors are readable). Optional: one `@font-palette-values` custom palette preset.
- Preset tabs: TypeScript, Python, Rust, SQL, Bash, JSON, plus **Prose stress test**. A Reset button restores the preset after edits.
- CSS panel: live snippet reflecting the current font file, THME, DPTH and palette, plus a **Copy CSS** button.
- Honest-limitations note (see above), license links.
- One root README Demos row.

Out: the cross-line JS preview from the site, the Slack launcher, TTF download, file upload, sharing/permalinks, side-by-side comparison with Shiki or other highlighters, accuracy measurement, deployment, weakening bunfig.

## Architecture

```
Browser (Vite + React + TS + shadcn/ui)
  Header (credit, non-affiliation)
  PresetTabs (ts, py, rs, sql, sh, json, prose)
  Editor: native <textarea>  ── font only: font-family, font-variation-settings, font-palette
  Controls: font toggle (Highlight / plain), font file (Blend / standard),
            THME slider + theme buttons, DPTH slider, palette switch
  CssPanel + Copy CSS
  LimitationsNote
shared/fonts.ts     @font-face names, file names, COLRv1 support check
shared/css.ts       build the CSS snippet from settings (pure)
shared/settings.ts  clamp/round THME and DPTH, nearest preset, snapping note
shared/presets.ts   preset code and prose (hand-written)
public/fonts/       vendored woff2 files + OFL.txt + LICENSE-gpu-lexer.txt + LICENSES.md
```

No server and no API keys. Plain Vite dev server via `bun run dev`.

## Stack (one line each)

- **Bun + Vite + React + TS**: one-screen static app; reuse pins from `apps/gpt-live-studio`.
- **shadcn/ui** (minimalist preset): tabs, slider, switch, toggle group, button; add components on demand.
- **Vendored OFL/MIT fonts**: no runtime fetch, no npm font package needed.
- **Playwright** (pinned as in sibling apps): screenshot and mp4 capture.

## Tasks (vertical slices)

1. Scaffold with `bunx create-vite` (skip install); write `bunfig.toml` with `minimumReleaseAge = 259200` before `bun install`. Prove install and build.
2. Vendor fonts and licenses; declare `@font-face` for Highlight standard, Highlight Blend and plain Geist Mono; render a colored textarea.
3. Editor, preset tabs (6 languages + prose), Reset.
4. Controls: Highlight/plain toggle, Blend/standard choice with COLRv1 detection, THME slider and buttons, DPTH slider, light/dark palette.
5. CSS panel with Copy CSS.
6. Honesty notes, credit, non-affiliation, license links, README.
7. Tests, media, one root README row.

## Testing

- Cold-run safe: on a fresh checkout, the first `bun install && bun test` must pass. **No test may run `bun run build`, start a dev server, or launch a browser/ffmpeg under the default 5 s timeout** (PR #26 lesson). Tests check committed files and pure functions only.
- Cover: CSS snippet generation (font file, THME formatting including fractional values, DPTH, palette, `font-kerning: none`); THME/DPTH clamping and nearest-preset mapping; snapping note only for fractional THME on the standard font; all 7 presets exist and are non-empty; vendored font files exist with the recorded sha256 and the expected COLR version bytes are not required (check size/sha256 only); both license files are present and contain "SIL OPEN FONT LICENSE Version 1.1" and "MIT License"; source contains no tokenizer or highlighting library (for example no `shiki`, `prismjs`, `highlight.js`, `sugar-high`) and no JS that colors spans in the editor.

## Acceptance criteria (cloud agent)

- `cd apps/geist-mono-highlight-lab && bun install && bun run dev` works offline, with no keys.
- In a fresh worktree of the PR head, delete `dist/` and `node_modules/`, then run `bun install && bun test` as the first run; repeat at least 3 times; all pass. `bun install` leaves `bun.lock` unchanged; `bun run build` passes.
- Touch **only** `apps/geist-mono-highlight-lab/` plus **one** root README Demos row. **Branch from the latest main and rebase before opening the PR.** Never create a new repo. Open **exactly one PR**.
- Keep `bunfig.toml` `minimumReleaseAge = 259200`.
- Fonts are vendored unmodified with `OFL.txt` and `LICENSE-gpu-lexer.txt`.
- The editor is a native `<textarea>` colored only by the font. The toggle to plain Geist Mono, THME (fractional on Blend) and DPTH sliders, light/dark palette, Copy CSS, 6 language presets and the prose stress test all work in headless Chrome.
- The PR includes at least **one screenshot** and at least **one mp4 (h264/yuv420p)** showing: typing in the textarea with live font coloring, the plain Geist Mono toggle, theme changes and a fractional THME blend, DPTH change, light/dark palette, preset switching including the prose stress test, and Copy CSS. The first frames must not be white or blank, and extracted frames must have no black or blank panels.
- Verify from a fresh clone or fresh worktree of the PR head.
- Honest labels: approximate highlighting stated; prose stress test labeled; credit to Shu Ding / Vercel; "not affiliated" line present; no accuracy or speed claims.

## Deferred

Cross-line read-only preview, custom palette editor, comparison against grammar highlighters, Safari/Firefox checks, deployment.

## Post notes

Honest framing: experimental color font; highlighting is approximate. Credit Shu Ding (@shuding, Vercel). Say the demo is unofficial and not affiliated with Shu Ding or Vercel.
