import type {
  PlaywrightTestArgs, PlaywrightTestOptions, PlaywrightWorkerArgs, PlaywrightWorkerOptions, TestType,
} from '@playwright/test';
import type { PlaywrightLaunchOptions } from './index.js';

export * from '@playwright/test';
export { chromium } from './index.js';

/** Set with `use: { bloodwright: { ... } }`; `headless` and `channel` are Playwright's own `use` options. */
export type BloodwrightOptions = Omit<PlaywrightLaunchOptions, 'headless' | 'channel'>;

export const test: TestType<
  PlaywrightTestArgs & PlaywrightTestOptions,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions & { bloodwright: BloodwrightOptions }
>;
export default test;
