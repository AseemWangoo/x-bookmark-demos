import { chromium as playwrightChromium } from 'playwright';
import { withBloodwright } from './launch.js';

export * from 'playwright';
export { CDPClient, connectDirect, launchDirect } from './direct.js';

export const chromium = withBloodwright(playwrightChromium);
