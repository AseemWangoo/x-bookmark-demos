# Oracle Bug Hunt

A one-screen bug hunt for a small TypeScript shopping cart. The side panel lists hand-authored pricing rules. **Run oracles** checks the staged cart with Vitest and `@tanstack/oracles@0.0.1`, then runs `oracle-gaps` and shows the official killed and gaps counts. **Fix** copies in the corrected cart and runs the same checks.

This is an early preview. The npm release of `@tanstack/oracles@0.0.1` is younger than 72 hours, so the package is vendored from the official tarball (`vendor/tanstack-oracles`, MIT, Copyright (c) 2026-present Tanner Linsley) and depended on with `file:./vendor/tanstack-oracles`. `bunfig.toml` keeps `minimumReleaseAge = 259200`. Nothing here installs `@tanstack/oracles` from the registry.

The cart bugs and the oracle files are fixtures. They are not a live coding-agent session. No API key.

Source bookmark: [TanStack Oracles, @tan_stack](https://x.com/tan_stack/status/2128576101886918883). Blog: [Introducing TanStack Oracles](https://tanstack.com/blog/introducing-tanstack-oracles). See [PLAN.md](./PLAN.md).

## Run

```bash
cd apps/oracle-bug-hunt
bun install && bun run dev
```

Vite is on `http://127.0.0.1:5173` and proxies `/api` to the Bun server on port 8787.

`bun install` runs a postinstall that deletes `node_modules/@tanstack/oracles/node_modules/vitest` when Bun has installed the vendored package's own devDependency (`vitest@4.1.12`). The desk and `oracle-gaps` use the pinned `vitest@5.1.2`. Two copies would register `oracleProperty` on a different Vitest than the one that runs the file.

`DEMO=1 bun run dev` auto-plays Run oracles on the buggy cart, then Fix. Leave it unset to click through.

`GAP_SAMPLE=4` passes `--sample 4` to `oracle-gaps` (a bounded sample, not a full campaign). Unset runs the full check. The desk also passes `--contexts` equal to the machine's parallelism and `--seed 1`. The CLI default for contexts is parallelism minus 2, at most 16.

Killed and gaps are the counts from the `oracle-gaps` summary line, checked against `results.json`. A percentage on the desk is derived as killed / (killed + gaps). There is no `mutationScore` API. Exit 0 from `oracle-gaps` means the check finished; gaps may remain. A provisional run means a baseline law already failed, so those laws do not judge mutants.

## What the bugs are

The buggy fixture treats quantity 0 as 1, applies the coupon twice, and waives handling only when the post-discount amount is strictly above the threshold. The fixed fixture does not. The rules are the `law.statement` strings in `shared/laws.ts`.
