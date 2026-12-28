import { chromium as testChromium, test as base } from '@playwright/test';
import { launch, withBloodwright } from './launch.js';

export * from '@playwright/test';
export const chromium = withBloodwright(testChromium);

// Launches through the runner's own `playwright` so tracing, screenshots, and `use` options keep applying.
// The `proxy` use option of the running test or hook, which outranks a launch proxy.
let useProxy;

export const test = base.extend({
  _bloodwrightProxy: [async ({ proxy }, use) => {
    useProxy = proxy;
    await use();
  }, { auto: 'all-hooks-included' }],
  bloodwright: [{}, { option: true, scope: 'worker' }],
  browser: [async ({ playwright, browserName, headless, channel, launchOptions, connectOptions, bloodwright }, use) => {
    let browser;
    if (connectOptions) {
      browser = await playwright[browserName].connect(connectOptions.wsEndpoint, {
        ...connectOptions,
        launchOptions: { ...launchOptions, headless, channel },
      });
    } else if (browserName !== 'chromium') {
      browser = await playwright[browserName].launch();
    } else {
      const options = { ...launchOptions, ...bloodwright, headless };
      if (channel !== undefined) options.channel = channel;
      browser = await launch(playwright.chromium, options, { useProxy: () => useProxy });
    }
    await use(browser);
    await browser.close({ reason: 'Test ended.' });
  }, { scope: 'worker', timeout: 0 }],
});

export default test;
