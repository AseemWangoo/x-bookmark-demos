import type { Browser, BrowserType } from 'playwright';
import type { LaunchOptions } from './direct.js';

export * from 'playwright';
export { CDPClient, connectDirect, launchDirect } from './direct.js';
export type { ConnectOptions, LaunchOptions } from './direct.js';

export type PlaywrightLaunchOptions = LaunchOptions & {
  slowMo?: number;
  headers?: Record<string, string>;
  proxy?: { server: string; bypass?: string; username?: string; password?: string };
  downloadsPath?: string;
};

export const chromium: Omit<BrowserType, 'launch'> & {
  launch(options?: PlaywrightLaunchOptions): Promise<Browser>;
};
