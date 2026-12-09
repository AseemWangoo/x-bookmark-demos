# Freehand Meter Lab

Inspired-by TypeScript reimplementation of [Microsoft Freehand](https://github.com/microsoft/FreeHand) (MIT). Not official Freehand. Not affiliated with or endorsed by Microsoft.

One bash tool, a short descriptive prompt, a `transcript.json` the model can prune, and a token / cost / time meter. The fixture task is "make the failing tests pass." With no API key the desk plays a **recorded** trace (including a prune). With `AI_GATEWAY_API_KEY`, Live is opt-in through the Vercel AI Gateway (`ai@7.1.0`, `@ai-sdk/gateway@4.0.162`, default model `openai/gpt-6-astra`, override `AI_GATEWAY_MODEL`).

Official Freehand has **no sandbox**. This desk confines bash to a unique temp directory, allowlists the environment (no inherited API keys), clamps `timeout_s` to 30 seconds, kills the process group on timeout or cancel, cancels stream reads, and refuses detached / `nohup` jobs. Isolation is best-effort (user and mount namespace, not a VM).

The Heavy preset reruns the **same** fixture under a contrast harness written for this desk: a longer workflow prompt, a fixed 10 second timeout, and a history that only grows. It is not a copy of a commercial system prompt and it is not the paper's 11-setting comparison.

Paper, for citation only — those measurements are the authors', not this desk's:

```bibtex
@article{zeng2026freehand,
  title  = {Freehand: The Bitter Lesson Comes to Agent Harnesses},
  author = {Zeng, Zezi and Zhao, Yuke and Tian, Muzhao and Yang, Yifan and Dai, Qi and Liu, Bei and Qiu, Kai
            and Zhuang, Bohan and Zhu, Jihua and Luo, Chong},
  journal = {arXiv preprint arXiv:2612.02442},
  year   = {2026}
}
```

Adapted prompt and bash description: see `NOTICE` and the header on `server/prompt.ts`.

```bash
cd apps/freehand-meter-lab && bun install && bun run dev
```

`DEMO=1 bun run dev` auto-plays the recorded Freehand-style trace, then the heavy preset.
