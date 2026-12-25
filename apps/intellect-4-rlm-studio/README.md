# INTELLECT-4 RLM Studio

A workbench for how a recursive language model run looks: the model writes Python in a persistent kernel, keeps intermediate results in variables, starts sub-agents, and compacts its context.

```bash
cd apps/intellect-4-rlm-studio && bun install && bun run dev
```

Open http://127.0.0.1:5173.

## Honesty

INTELLECT-4's Python kernel, compaction, and sub-agent behavior come from Prime Intellect's harness (Prime Agent / nano-rlm), not from the plain OpenRouter API. Over OpenRouter the model returns text, reasoning, and tool calls for the tools the caller defines. This app runs its own small harness and labels it **demo harness (not Prime Agent)**. The model column and the demo harness column stay visually separate.

The kernel is a **local Python kernel**, not a sandbox. It is limited to the bundled sample data. If `python3` is missing, the app uses a **simulated kernel (JavaScript)** and labels it that way.

## Modes

**Replay** is the default and needs no key. It plays hand-authored traces in `fixtures/`. Every trace, kernel step, variable, compaction event, and sub-agent node is labeled **replay fixture (hand-authored)**. Those traces were written for this demo. They are not live INTELLECT-4 output and not a recorded run.

**Live** needs your OpenRouter key. The browser calls `POST https://openrouter.ai/api/v1/chat/completions` with model `prime-intellect/intellect-4`, the demo harness tools, and `reasoning: { effort }` (`low` | `high` | `max`, default `max`). Live model output is labeled **live INTELLECT-4 via OpenRouter**. Token counts come from OpenRouter `usage` and are labeled **from OpenRouter usage**.

The key is held in memory only. It is not written to `localStorage`, not logged, not put in a URL, and not committed. **Forget key** clears it. On 401, 402, 403, 404, 429, or a network error, the studio shows the error and offers replay. It never swaps in a fixture labeled live.

## Presets

- Cross-document synthesis
- Structured data audit
- Parallel code triage
- Custom prompt

Sample files in `samples/` were generated for this demo, CC0.

## Demo harness tools

- `run_python` — persistent kernel
- `spawn_subagent` — task, name
- `compact_context` — the model writes a handoff summary; the new context is the system prompt plus that summary

Loop limits: max steps, sub-agent depth 2, max sub-agents, max compactions, overall timeout.

The compaction meter uses a small labeled **demo budget**, not the model's 1M-token window.

## Credit

INTELLECT-4 weights by Prime Intellect, MIT License.

- Model card: https://huggingface.co/PrimeIntellect/INTELLECT-4
- Blog: https://www.primeintellect.ai/blog/intellect-4
- Report: https://arxiv.org/abs/2612.35428

Unofficial demo, not affiliated with Prime Intellect.

If benchmark numbers are shown, they are tagged **Prime Intellect claim (Prime Agent harness)**. This studio does not measure those scores.
