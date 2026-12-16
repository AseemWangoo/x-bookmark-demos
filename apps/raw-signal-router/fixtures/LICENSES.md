# Sample media licenses

Every file in `fixtures/media/` was generated for this demo and is dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

No third-party photographs, recordings, or stock clips are included.

| Files | How they were made |
| --- | --- |
| `*.pdf` | Text invoices and notes drawn by `scripts/make-fixtures.ts` with the built-in Helvetica font. Companies (Northwind Paper, Harbor Desk, Lumen Goods) are fictional. |
| `*.png` | Screenshots drawn by the same script with an original bitmap font. |
| `*.wav` | Speech synthesized by espeak-ng from original scripts in `fixtures/catalog.ts`. espeak-ng is the synthesizer only; it is not vendored. The recordings are dedicated CC0. |
| `*.mp4` | Short H.264 clips encoded by ffmpeg from PNG frames drawn by the same script. Pixel format yuv420p. |
| `fixtures/previews/*.png` | Still frames of the PDF and video samples, drawn by the same script. The desk shows these instead of embedding the browser PDF plugin. |

Recorded decisions in `fixtures/results/` are hand-authored fixtures, not captured model output. The desk labels them `recorded fixture (hand-authored)`.
