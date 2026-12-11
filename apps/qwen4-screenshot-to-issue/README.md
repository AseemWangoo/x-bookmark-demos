# Qwen4 Screenshot to Issue

A one-screen desk: drop a screenshot or a short clip of a UI bug and get an editable issue draft. The draft is never posted to GitHub.

```bash
cd apps/qwen4-screenshot-to-issue && bun install && bun run dev
```

Model: **Qwen4-35B-A3B**. Publisher claims, not measured here: Apache 2.0, 35B total / 3B active, 1M context, vision.

## Modes

Recorded is the default, even when `OPENROUTER_API_KEY` is set. The two fixture drafts (checkout screenshot, toast clip) replay saved text. Every recorded meter number is labeled **recorded**. Those numbers were authored for the walkthrough. They are not a live measurement.

Live is opt-in:

- Ollama `qwen4:35b-a3b` at `OLLAMA_HOST` (default `http://127.0.0.1:11434`), called with `fetch`
- OpenRouter `qwen/qwen4-35b-a3b` via `openai@7.71.0` and `OPENROUTER_API_KEY`

Clips are sampled into still frames in the browser and sent as images. This desk does not claim Ollama accepts video. Reasoning is requested at **low**, and retried at **off** if the provider rejects that setting. The meter records which one was used.

Time to first token is wall-clock time from the request start to the first content token. Tokens/sec uses reported `eval_count` (Ollama) or `completion_tokens` (OpenRouter), divided by the wall-clock window after the first token. If that counter is missing, the rate is labeled **estimate**.

If the selected live provider does not answer and a fixture is loaded, the desk says so and plays that fixture.
