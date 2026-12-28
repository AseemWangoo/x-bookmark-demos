import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from './index.js';
import { operationTimeout } from './launcher.js';
import { diffSnapshots, formatAriaTree, parseRef } from './snapshot.js';

const selectionOptions = ['engine', 'executablePath', 'cdpUrl', 'headless'];

async function pageInfo(page, tabIndex) {
  return { url: page.url(), title: await page.title(), tabIndex };
}

class BrowserSession {
  snapshots = new WeakMap();
  lifetime = new AbortController();
  activePage;

  constructor(browser, context, launchOptions) {
    this.browser = browser;
    this.context = context;
    this.launchOptions = { ...launchOptions, engine: launchOptions.engine ?? 'auto', headless: launchOptions.headless ?? true };
  }

  page() {
    const page = this.activePage;
    return page && !page.isClosed() ? page : this.activePage = this.context.pages()[0];
  }

  state(page) {
    if (!this.snapshots.has(page)) {
      const state = { cdp: undefined, lastSnapshotLines: undefined, refs: new Map() };
      this.snapshots.set(page, state);
      page.on('framenavigated', (frame) => {
        if (frame !== page.mainFrame()) return;
        state.lastSnapshotLines = undefined;
        state.refs.clear();
      });
    }
    return this.snapshots.get(page);
  }

  async cdp(page) {
    const state = this.state(page);
    return state.cdp ??= await this.context.newCDPSession(page);
  }

  async info(page) {
    return pageInfo(page, this.context.pages().indexOf(page));
  }
}

export class SessionManager {
  #sessions = new Map();
  #operations = new Map();

  #run(name, operation) {
    let queue = this.#operations.get(name);
    if (!queue) {
      queue = { pending: Promise.resolve(), opening: undefined, closed: false };
      this.#operations.set(name, queue);
    }
    const result = queue.pending.then(() => {
      if (queue.closed) throw new Error('Session closed: ' + name);
      return operation(queue);
    });
    const pending = result.catch(() => {}).finally(() => {
      if (this.#operations.get(name) === queue && queue.pending === pending) this.#operations.delete(name);
    });
    queue.pending = pending;
    return result;
  }

  #get(name) {
    const session = this.#sessions.get(name);
    if (!session) throw new Error('No open session: ' + name);
    return session;
  }

  #withPage(name, operation) {
    return this.#run(name, () => {
      const session = this.#get(name);
      const page = session.page();
      if (!page) throw new Error('No open tab in session: ' + name);
      return operation(session, page);
    });
  }

  async #launch(session, queue, previous, options) {
    if (previous) {
      this.#sessions.delete(session);
      await previous.browser.close();
    }
    if (queue.closed) throw new Error('Session closed: ' + session);

    const browser = await chromium.launch(options);
    try {
      if (queue.closed) throw new Error('Session closed: ' + session);
      const context = await browser.newContext();
      if (queue.closed) throw new Error('Session closed: ' + session);
      const current = new BrowserSession(browser, context, options);
      this.#sessions.set(session, current);
      browser.once('disconnected', () => {
        current.lifetime.abort();
        if (this.#sessions.get(session) === current) this.#sessions.delete(session);
      });
      return current;
    } catch (error) {
      await browser.close();
      throw error;
    }
  }

  open({ session = 'default', url, engine, executablePath, cdpUrl, headless, lowMemory, timeout }) {
    const options = { engine, executablePath, cdpUrl, headless, lowMemory, timeout };
    return this.#run(session, async (queue) => {
      let current = this.#sessions.get(session);
      if (!current || selectionOptions.some(key => options[key] !== undefined && options[key] !== current.launchOptions[key])) {
        queue.opening = this.#launch(session, queue, current, options);
        try {
          current = await queue.opening;
        } finally {
          queue.opening = undefined;
        }
      }
      const page = current.page() ?? (current.activePage = await current.context.newPage());
      const state = current.state(page);
      state.lastSnapshotLines = undefined;
      state.refs.clear();
      await page.goto(url, { timeout });
      return { session, ...await current.info(page) };
    });
  }

  snapshot({ session = 'default', diff = false, interactive = false } = {}) {
    return this.#withPage(session, async (current, page) => {
      const state = current.state(page);
      const cdp = await current.cdp(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const snapshot = formatAriaTree(nodes, { interactive });
      const isDiff = diff && state.lastSnapshotLines !== undefined;
      const { text, changed } = isDiff
        ? diffSnapshots(state.lastSnapshotLines, snapshot.lines)
        : { text: snapshot.text, changed: true };
      state.lastSnapshotLines = snapshot.lines;
      state.refs = snapshot.refs;
      const { url, title } = await current.info(page);
      return { session, url, title, text, isDiff, changed, refsCount: snapshot.refs.size };
    });
  }

  #target(name, target, operation) {
    return this.#withPage(name, async (session, page) => {
      const ref = parseRef(target);
      if (!ref) return operation(page.locator(target), false);
      const entry = session.state(page).refs.get(ref);
      if (!entry) throw new Error('Unknown ref: ' + ref + '; take a snapshot first');
      const cdp = await session.cdp(page);
      const slot = 'bloodwright:' + randomUUID();
      let handle;
      try {
        const { object } = await cdp.send('DOM.resolveNode', {
          backendNodeId: entry.backendDOMNodeId, objectGroup: slot,
        });
        await cdp.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: 'function (slot) { globalThis[slot] = this; }',
          arguments: [{ value: slot }],
        });
        handle = await page.evaluateHandle((key) => {
          const node = globalThis[key];
          delete globalThis[key];
          return node;
        }, slot);
        const element = handle.asElement();
        if (!element) throw new Error('Ref is no longer available: ' + ref);
        return await operation(element, true);
      } finally {
        await handle?.dispose().catch(() => {});
        await cdp.send('Runtime.releaseObjectGroup', { objectGroup: slot }).catch(() => {});
      }
    });
  }

  click({ session = 'default', target, timeout }) {
    return this.#target(session, target, element => element.click({ timeout }));
  }

  fill({ session = 'default', target, value, timeout }) {
    return this.#target(session, target, element => element.fill(value, { timeout }));
  }

  type({ session = 'default', target, text, timeout }) {
    return this.#target(session, target, (element, isRef) => {
      if (!isRef) return element.pressSequentially(text, { timeout });
      return element.type(text, { timeout });
    });
  }

  press({ session = 'default', target, key, timeout }) {
    if (!target) return this.#withPage(session, (_, page) => page.keyboard.press(key));
    return this.#target(session, target, element => element.press(key, { timeout }));
  }

  hover({ session = 'default', target, timeout }) {
    return this.#target(session, target, element => element.hover({ timeout }));
  }

  select({ session = 'default', target, value, timeout }) {
    return this.#target(session, target, element => element.selectOption(value, { timeout }));
  }

  text({ session = 'default', target = 'body', timeout } = {}) {
    return this.#target(session, target, async element => ({ text: await element.innerText({ timeout }) }));
  }

  eval({ session = 'default', expression }) {
    return this.#withPage(session, async (_, page) => ({ value: await page.evaluate(expression) }));
  }

  screenshot({ session = 'default', path, fullPage = false, timeout } = {}) {
    return this.#withPage(session, async (_, page) => {
      const png = await page.screenshot({ path, fullPage, timeout, type: 'png' });
      return path === undefined ? { base64: png.toString('base64') } : { path };
    });
  }

  #navigate(session, method, timeout) {
    return this.#withPage(session, async (current, page) => {
      await page[method]({ timeout });
      return { session, ...await current.info(page) };
    });
  }

  back({ session = 'default', timeout } = {}) {
    return this.#navigate(session, 'goBack', timeout);
  }

  forward({ session = 'default', timeout } = {}) {
    return this.#navigate(session, 'goForward', timeout);
  }

  reload({ session = 'default', timeout } = {}) {
    return this.#navigate(session, 'reload', timeout);
  }

  tabs({ session = 'default' } = {}) {
    return this.#run(session, async () => {
      const current = this.#get(session);
      const active = current.page();
      const tabs = await Promise.all(current.context.pages().map(async (page, index) => ({
        ...await pageInfo(page, index), active: page === active,
      })));
      return { session, tabs };
    });
  }

  newTab({ session = 'default', url, timeout } = {}) {
    return this.#run(session, async () => {
      const current = this.#get(session);
      const page = current.activePage = await current.context.newPage();
      if (url !== undefined) await page.goto(url, { timeout });
      return { session, ...await current.info(page) };
    });
  }

  switchTab({ session = 'default', index }) {
    return this.#run(session, async () => {
      const current = this.#get(session);
      const page = current.context.pages()[index];
      if (!page) throw new Error('No tab at index: ' + index);
      await page.bringToFront();
      current.activePage = page;
      return { session, ...await current.info(page) };
    });
  }

  closeTab({ session = 'default', index } = {}) {
    return this.#run(session, async () => {
      const current = this.#get(session);
      const pages = current.context.pages();
      const tabIndex = index ?? pages.indexOf(current.page());
      const page = pages[tabIndex];
      if (!page) throw new Error('No tab at index: ' + tabIndex);
      await page.close();
      return { session, tabIndex };
    });
  }

  wait({ session = 'default', target, timeout }) {
    const milliseconds = typeof target === 'number' || /^\d+$/.test(target) ? Number(target) : undefined;
    if (milliseconds !== undefined) {
      return this.#withPage(session, async (current) => {
        await delay(operationTimeout(milliseconds), undefined, { signal: current.lifetime.signal });
      });
    }
    return this.#target(session, target, (element, isRef) => isRef
      ? element.waitForElementState('visible', { timeout }) : element.waitFor({ state: 'visible', timeout }));
  }

  listSessions() {
    return [...this.#sessions.keys()];
  }

  status({ session = 'default' } = {}) {
    return this.#run(session, async () => {
      const current = this.#sessions.get(session);
      const page = current?.page();
      return {
        session, open: Boolean(current), tabs: current?.context.pages().length ?? 0,
        ...(page ? await current.info(page) : { url: null, title: null, tabIndex: null }),
      };
    });
  }

  async close({ session = 'default' } = {}) {
    const queue = this.#operations.get(session);
    if (queue) {
      queue.closed = true;
      this.#operations.delete(session);
    }
    const current = this.#sessions.get(session);
    this.#sessions.delete(session);
    if (current) await current.browser.close();
    await queue?.opening?.catch(() => {});
    return { session, closed: Boolean(current) };
  }

  async closeAll() {
    const names = new Set([...this.#sessions.keys(), ...this.#operations.keys()]);
    const results = await Promise.allSettled([...names].map(session => this.close({ session })));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
}
