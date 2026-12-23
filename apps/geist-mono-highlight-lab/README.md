# Geist Mono Highlight Lab

A one-screen lab for **Geist Mono Highlight**: a native `<textarea>` whose syntax colors come only from the color font. No JavaScript tokenizer, no highlighting library, no API keys, and no runtime network calls.

```bash
cd apps/geist-mono-highlight-lab && bun install && bun run dev
```

Open http://127.0.0.1:5173.

## What it does

- Edit TypeScript, Python, Rust, SQL, Bash, JSON, or a prose stress test in one textarea.
- Toggle Geist Mono Highlight against plain Geist Mono at the same size.
- Choose the Blend WOFF2 (COLRv1, fractional THME) or the standard WOFF2 (COLRv0, nearest preset).
- Move THME (0–6) and DPTH (0–100), switch light/dark/custom palettes, and copy the CSS.

Highlighting is approximate. The font can color prose words as keywords, miss real keywords, and change colors when line breaks change. Colors do not mean the code is valid.

## Fonts

Vendored unmodified under `public/fonts/`. See `public/fonts/LICENSES.md` for source URLs, sha256 hashes, and licenses (`OFL.txt` for the fonts, `LICENSE-gpu-lexer.txt` for the compressed model).

Preset samples were generated for this demo, CC0.

## Credit

Font and lexer by Shu Ding (Vercel), based on Geist Mono and gpu-lexer. Unofficial demo, not affiliated with or endorsed by Shu Ding or Vercel.
