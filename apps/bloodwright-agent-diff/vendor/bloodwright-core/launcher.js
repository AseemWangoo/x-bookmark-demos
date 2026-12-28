import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, delimiter, isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const windows = process.platform === 'win32';
const bloodNames = ['blood-browser'];
const chromiumNames = [
  'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser',
  'chrome', 'microsoft-edge', 'microsoft-edge-stable', 'msedge', 'brave-browser', 'brave',
];
const chromiumLowMemoryFlags = [
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  '--disable-component-extensions-with-background-pages', '--disable-field-trial-config',
];
const managedFlags = new Set([
  '--remote-debugging-port', '--remote-debugging-address', '--remote-debugging-pipe',
  '--user-data-dir', '--headless', '--host', '--port', '--remote-allow-origins',
]);

// Install locations Playwright uses for its branded channels.
const channels = Object.fromEntries([
  ['chrome', '/opt/google/chrome/chrome', 'Google Chrome', 'Google\\Chrome', 'chrome.exe'],
  ['chrome-beta', '/opt/google/chrome-beta/chrome', 'Google Chrome Beta', 'Google\\Chrome Beta', 'chrome.exe'],
  ['chrome-dev', '/opt/google/chrome-unstable/chrome', 'Google Chrome Dev', 'Google\\Chrome Dev', 'chrome.exe'],
  ['chrome-canary', '/opt/google/chrome-canary/chrome', 'Google Chrome Canary', 'Google\\Chrome SxS', 'chrome.exe'],
  ['msedge', '/opt/microsoft/msedge/msedge', 'Microsoft Edge', 'Microsoft\\Edge', 'msedge.exe'],
  ['msedge-beta', '/opt/microsoft/msedge-beta/msedge', 'Microsoft Edge Beta', 'Microsoft\\Edge Beta', 'msedge.exe'],
  ['msedge-dev', '/opt/microsoft/msedge-dev/msedge', 'Microsoft Edge Dev', 'Microsoft\\Edge Dev', 'msedge.exe'],
  ['msedge-canary', undefined, 'Microsoft Edge Canary', 'Microsoft\\Edge SxS', 'msedge.exe'],
].map(([name, linux, mac, windowsDirectory, windowsBinary]) => [name, {
  linux,
  darwin: '/Applications/' + mac + '.app/Contents/MacOS/' + mac,
  win32: windowsDirectory + '\\Application\\' + windowsBinary,
}]));

async function findChannel(channel, env) {
  let candidates;
  if (channel === 'chromium') {
    const { chromium } = await import('playwright');
    candidates = [chromium.executablePath()];
  } else {
    if (!Object.hasOwn(channels, channel)) throw new Error('Unknown browser channel: ' + channel);
    const path = channels[channel][process.platform];
    const prefixes = [
      env.LOCALAPPDATA, env.PROGRAMFILES, env['PROGRAMFILES(X86)'],
      env.HOMEDRIVE && env.HOMEDRIVE + '\\Program Files', env.HOMEDRIVE && env.HOMEDRIVE + '\\Program Files (x86)',
    ].filter(Boolean);
    candidates = !path ? [] : windows ? prefixes.map(prefix => join(prefix, path)) : [path];
  }
  for (const path of candidates) {
    if (await isExecutable(path)) return path;
  }
  throw new Error('Browser channel is not installed: ' + channel);
}

async function isExecutable(path) {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function findBinary(name, env) {
  if (name.includes('/') || (windows && name.includes('\\'))) {
    const path = resolve(name);
    return await isExecutable(path) ? path : undefined;
  }
  for (const directory of (env.PATH ?? env.Path ?? '').split(delimiter).filter(isAbsolute)) {
    const path = resolve(directory, windows && !name.endsWith('.exe') ? name + '.exe' : name);
    if (await isExecutable(path)) return path;
  }
}

export async function discoverBrowser({ engine = 'auto', executablePath, channel, env = {} } = {}) {
  if (!['auto', 'blood', 'chromium'].includes(engine)) throw new Error('Unknown browser engine');
  const searchEnv = { ...process.env, ...env };
  if (channel !== undefined && executablePath === undefined) {
    if (engine === 'blood') throw new Error('Blood Browser does not have browser channels');
    return { executablePath: await findChannel(channel, searchEnv), engine: 'chromium' };
  }
  const override = executablePath ?? searchEnv.BLOODWRIGHT_BROWSER_PATH;
  if (override !== undefined) {
    const path = await findBinary(override, searchEnv);
    if (!path) throw new Error('Configured browser executable is not executable or was not found');
    const kind = /^blood-browser(?:\.exe)?$/i.test(basename(path)) ? 'blood' : 'chromium';
    return { executablePath: path, engine: engine === 'auto' ? kind : engine };
  }
  for (const kind of engine === 'auto' ? ['blood', 'chromium'] : [engine]) {
    for (const name of kind === 'blood' ? bloodNames : chromiumNames) {
      const path = await findBinary(name, searchEnv);
      if (path) return { executablePath: path, engine: kind };
    }
  }
  throw new Error('No supported browser found; install one or set BLOODWRIGHT_BROWSER_PATH');
}

function proxyArgs(proxy) {
  if (typeof proxy?.server !== 'string' || !proxy.server.trim()) throw new TypeError('Proxy server must be a non-empty string');
  const server = proxy.server.trim();
  const url = new URL(server.includes('://') ? server : 'http://' + server);
  if (url.protocol.startsWith('socks') && (proxy.username || proxy.password)) {
    throw new Error('Chromium does not support SOCKS proxy authentication');
  }
  const hosts = (proxy.bypass ?? '').split(',').map(host => host.trim()).filter(Boolean);
  const bypass = hosts.map(host => host.startsWith('.') ? '*' + host : host);
  // Chromium skips the proxy for loopback addresses unless told otherwise; match Playwright.
  const loopback = ['localhost', '127.0.0.1', '::1', '[::]', '[::1]', '<loopback>', '<-loopback>'];
  if (!hosts.some(host => loopback.includes(host))) bypass.push('<-loopback>');
  return [
    '--proxy-server=' + url.protocol + '//' + url.host,
    ...(bypass.length ? ['--proxy-bypass-list=' + bypass.join(';')] : []),
  ];
}

export function launchArgs(engine, profile, {
  headless = true, args = [], lowMemory = true, chromiumSandbox, ignoreDefaultArgs = false, proxy,
} = {}) {
  if (typeof ignoreDefaultArgs !== 'boolean' && !Array.isArray(ignoreDefaultArgs)) {
    throw new TypeError('ignoreDefaultArgs must be a boolean or an array of flags');
  }
  const defaults = (flags) => ignoreDefaultArgs === true ? []
    : flags.filter(flag => !(ignoreDefaultArgs || []).includes(flag));
  if (engine === 'blood' && !headless) throw new Error('Blood Browser only supports headless launch');
  for (const arg of args) {
    const flag = arg.trim().split('=', 1)[0];
    const normalized = flag.replace(/^(?:--?|\/)/, '--').toLowerCase();
    if (managedFlags.has(normalized)) {
      throw new Error('Browser arguments must not override managed CDP, profile, or headless flags');
    }
  }
  const opensPage = args.some((arg) => {
    const value = arg.trim();
    return /^--?app=/.test(value) || (value !== '' && !value.startsWith('-') && !(windows && value.startsWith('/')));
  });
  return [
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    ...(chromiumSandbox === false ? ['--no-sandbox'] : []),
    ...(proxy ? proxyArgs(proxy) : []),
    ...defaults(engine !== 'chromium' ? [] : [
      ...(headless ? ['--headless=new'] : []),
      '--no-first-run', '--no-default-browser-check',
      ...(opensPage ? [] : ['--no-startup-window']),
      '--disable-dev-shm-usage', '--enable-features=CDPScreenshotNewSurface',
      ...(lowMemory ? chromiumLowMemoryFlags : []),
    ]),
    ...args,
    ...defaults(engine === 'chromium' ? [] : ['about:blank']),
  ];
}

export function operationTimeout(timeout = 30_000) {
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2_147_483_647) {
    throw new Error('Timeout must be an integer from 0 to 2147483647 milliseconds');
  }
  return timeout;
}

function localEndpoint(port, path) {
  const number = Number(port);
  if (!Number.isInteger(number) || number < 1 || number > 65535 || !/^\/devtools\/browser\/[\w-]+$/.test(path)) return;
  return 'ws://127.0.0.1:' + number + path;
}

function signalProcess(child, signal, group = false) {
  if (!child.pid) return;
  try {
    if (group && !windows) process.kill(-child.pid, signal);
    else if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

async function exitsWithin(exited, ms) {
  const controller = new AbortController();
  try {
    return await Promise.race([
      exited.then(() => true),
      delay(ms, false, { signal: controller.signal, ref: false }),
    ]);
  } finally {
    controller.abort();
  }
}

export async function launchBrowser(options = {}) {
  const timeout = operationTimeout(options.timeout);
  const browser = await discoverBrowser(options);
  const profile = await mkdtemp(join(tmpdir(), 'bloodwright-'));
  let child;
  try {
    // Chromium exits when this pipe closes, so it cannot outlive a killed or crashed parent.
    const pipe = browser.engine === 'chromium';
    const flags = launchArgs(browser.engine, profile, options);
    child = spawn(browser.executablePath, pipe ? ['--remote-debugging-pipe', ...flags] : flags, {
      env: { ...process.env, ...options.env },
      stdio: ['ignore', 'ignore', 'pipe', ...(pipe ? ['pipe', 'pipe'] : [])],
      detached: !windows,
      windowsHide: true,
    });
  } catch (error) {
    await rm(profile, { recursive: true, force: true });
    throw error;
  }
  let exited = false;
  const closed = new Promise((resolve) => child.once('close', () => {
    exited = true;
    resolve();
  }));
  let spawnError;
  child.on('error', (error) => { spawnError = error; });
  let stderr = '';
  let advertised;
  let announce;
  const announced = new Promise((resolve) => { announce = resolve; });
  for (const stream of child.stdio.slice(3)) stream.on('error', () => {}).resume();
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    if (advertised) return;
    stderr = (stderr + chunk).slice(-4096);
    const match = /DevTools listening on ws:\/\/(?:127\.0\.0\.1|localhost):(\d+)(\/devtools\/browser\/[\w-]+)\s/.exec(stderr);
    if (match) advertised = localEndpoint(match[1], match[2]);
    if (advertised) announce();
  });
  let cleanup;
  function close() {
    return cleanup ??= (async () => {
      try {
        signalProcess(child, 'SIGTERM');
        if (!await exitsWithin(closed, 4000)) {
          signalProcess(child, 'SIGKILL', true);
          if (!await exitsWithin(closed, 4000)) throw new Error('Browser did not exit');
        }
      } finally {
        await rm(profile, { recursive: true, force: true, maxRetries: 3 });
      }
    })();
  }
  const deadline = timeout ? performance.now() + timeout : Infinity;
  try {
    while (performance.now() < deadline) {
      if (spawnError) throw spawnError;
      if (exited || child.exitCode !== null || child.signalCode !== null) {
        throw new Error('Browser exited before its DevTools endpoint was ready');
      }
      const activePort = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return '';
      });
      const [port, path = ''] = activePort.trim().split(/\r?\n/);
      const endpoint = localEndpoint(port, path) ?? advertised;
      if (endpoint) return { endpoint, pid: child.pid, close };
      const poll = new AbortController();
      await Promise.race([
        announced,
        delay(Math.max(0, Math.min(50, deadline - performance.now())), undefined, { signal: poll.signal }),
      ]);
      poll.abort();
    }
    throw new Error('Timed out waiting for the browser DevTools endpoint');
  } catch (error) {
    await close();
    throw error;
  }
}
