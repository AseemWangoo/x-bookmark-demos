# bloodwright-core

Browser-agnostic, low-resource Playwright drop-in for Chrome, Chromium, Edge, Brave, [Blood Browser](https://github.com/context-dot-dev/blood-browser), or any CDP-compatible browser.

**Status: pre-alpha.** Bloodwright reuses Playwright over CDP, so you keep Playwright's locators and assertions, subject to your browser's support. Full Playwright parity has not been established.

## Install

Requires Node.js 22.4+ and an installed CDP-compatible browser.

```sh
npm install bloodwright-core
```

## Use

```ts
import { chromium } from 'bloodwright-core';

const browser = await chromium.launch({ engine: 'chromium' });
const page = await browser.newPage();
await page.goto('https://example.com');
await browser.close();
```

Omit `engine` to auto-detect a browser (Blood Browser first, then Chrome, Chromium, Edge, or Brave), set `executablePath` to select a binary, or pass `cdpUrl` to attach to a running browser.

### Launch options

`chromium.launch` also accepts these Playwright options; others throw.

- `channel`: run an installed `chrome`, `msedge` (and their `-beta`, `-dev`, `-canary` builds), or `chromium` (from `npx playwright install chromium`). `executablePath` takes precedence.
- `chromiumSandbox`: `false` adds `--no-sandbox`. Unlike Playwright, the sandbox is on by default.
- `ignoreDefaultArgs`: `true` or a list of flags to drop from Bloodwright's defaults. The CDP and profile flags it needs are always kept.
- `proxy`: `{ server, bypass, username, password }`. Credentials apply to contexts created with `browser.newContext` or `browser.newPage`, not the browser's default context.
- `downloadsPath`: directory for downloaded files. Playwright also keeps its temporary artifacts there.

## Playwright Test

```sh
npm install bloodwright-core
npm install -D @playwright/test
```

```ts
// example.spec.ts
import { test, expect } from 'bloodwright-core/test';

test('has a title', async ({ page }) => {
  await page.goto('https://example.com');
  await expect(page).toHaveTitle('Example Domain');
});
```

Run it with `npx playwright test`. Chromium projects launch through Bloodwright; Firefox and WebKit projects use stock Playwright. `headless`, `channel`, `launchOptions`, and other `use` options work as usual. Set Bloodwright's own options, such as `engine`, `executablePath`, or `cdpUrl`, with `use: { bloodwright: { engine: 'chromium' } }`.

The package is ES modules only: on Node.js older than 22.12, set `"type": "module"` in your `package.json`.

For raw CDP without Playwright:

```ts
import { connectDirect } from 'bloodwright-core/direct';

const cdp = await connectDirect(cdpUrl);
try {
  console.log(await cdp.send('Browser.getVersion'));
} finally {
  await cdp.close();
}
```

See the [migration guide](https://github.com/raihankhan-rk/bloodwright/blob/main/docs/MIGRATION.md) and the [repository](https://github.com/raihankhan-rk/bloodwright) for more. Licensed under Apache 2.0.
