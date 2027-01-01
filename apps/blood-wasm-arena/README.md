# Blood WASM Arena

A one-screen app that runs one task twice **in the browser**: parse an HTML page into its words and links, once with a Blood module compiled to WebAssembly and once with a plain JavaScript port of the same algorithm.

```bash
cd apps/blood-wasm-arena
bun install && bun run dev
```

Open http://127.0.0.1:5173. No Blood toolchain and no API keys are needed. The prebuilt `public/htmlx.wasm` is committed.

## What it measures

Timings shown in the app are **Measured in this browser**. The UI shows the user agent, the run count, and the median (plus min/max). Each run does 3 warm-up batches and 15 measured batches. Small inputs are repeated so each batch lasts well above timer resolution.

Blood time includes UTF-8 encode, copy into wasm memory, `extract`, copy out, and decode. JS time is this port on the same string, including its own UTF-8 encode.

If the Blood wasm median is lower, the UI says that as a measurement of this Blood build against this JS implementation in this browser. If JS wins, it says that plainly. Those lines are not a general claim about Blood vs JavaScript.

The extractor is a small tokenizer, not an HTML5 parser. Output format, identical for both:

```
W <n>
…words…
L <m>
…links…
```

Words are maximal runs of ASCII letters, digits, or bytes `>= 128`, with ASCII `A–Z` lowercased. Tags separate words. Comments, `<!…>` and `<?…>`, and the contents of `script` and `style` are skipped. `href` on `<a>` is collected (double, single, or unquoted) and entity-decoded.

## Wasm module

- Blood **v0.0.30**, published 2027-01-01T02:42:17Z (8:12 AM IST)
- `public/htmlx.wasm`: **25,677 bytes**, sha256 `9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811`
- Loaded with `WebAssembly.instantiate(module, {})`. Zero imports: no WASI, no glue.
- Boundary: `blood_alloc` / `extract` / `blood_free`. If `extract` returns a value with the high bit set, the needed size is `r & 0x7fffffff` and the call is retried.

## Rebuild (optional)

Running the demo does not need Blood. Rebuilding does:

```bash
# Debian/Ubuntu: apt-get install -y clang lld
./scripts/rebuild-wasm.sh --check
```

The script downloads Blood v0.0.30 linux-x86_64 (`blood-0.0.30-linux-x86_64.tar.gz`, 136,224,757 bytes, sha256 `634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab`) into gitignored `.blood-toolchain/`, verifies the checksum, and builds `blood/htmlx`.

Planning rebuilt with Debian clang 19.1.7 and LLD 19.1.7 and matched the committed bytes. This cloud VM has Ubuntu clang 18.1.3 and LLD 18.1.3. `--check` rebuilt a different module:

| Build | Bytes | sha256 |
| --- | --- | --- |
| committed (planning, clang 19.1.7) | 25,677 | `9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811` |
| this VM rebuild (clang 18.1.3) | 25,798 | `5e1336a2d8b27f2c99c81ce18f5da15c70699d0d6c014d32325506f29d2ae449` |

The committed module still loads and matches the JS output on the bundled samples. The demo keeps the committed `.wasm`.

## Planning-time timings (prototype, not this app)

Machine: Debian 13 x86-64 KVM VM, 8 vCPU Intel Xeon, headless Google Chrome 157.0.8103.78, Bun 1.4.4. Method matched the app: warm-up, batched calls, median per call.

| Page | Bytes | Chrome Blood ms | Chrome JS ms |
| --- | --- | --- | --- |
| sample | 250 | 0.0032 | 0.0079 |
| shop index | 755 | 0.0054 | 0.0145 |
| rust-lang.org | 18,595 | 0.108 | 0.374 |
| Hacker News | 32,241 | 0.208 | 0.550 |
| MDN WebAssembly | 176,310 | 0.780 | 2.400 |
| blood-lang.org | 190,920 | 1.000 | 3.200 |
| Wikipedia WebAssembly | 665,317 | 2.800 | 11.050 |

On that one machine the Blood wasm median was lower than this JS port on every sample. That is a prototype measurement of one Blood build against one JS implementation, not a general result.

## Publisher claims (not measured here)

- Blood README tagline: "A stupidly fast language for building anything"
- Blood README: wasm "benchmark module is 25% to 27% smaller than the Rust version after gzip"
- Firecrawl's Blood port speed claims, including "11x faster than Rust"

## Credit

Blood by Anomaly, MIT.

Unofficial demo, not affiliated with Anomaly.

`minimumReleaseAge = 259200` stays in `bunfig.toml`. npm dependencies are exact pins.
