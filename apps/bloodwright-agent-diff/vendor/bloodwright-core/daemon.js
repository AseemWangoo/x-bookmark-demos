import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { operationTimeout } from './launcher.js';
import { SessionManager } from './session.js';

const windows = process.platform === 'win32';
const daemonFile = fileURLToPath(import.meta.url);
const sessionMethods = new Set([
  'open', 'snapshot', 'click', 'fill', 'type', 'press', 'hover', 'select', 'text', 'eval',
  'screenshot', 'back', 'forward', 'reload', 'tabs', 'newTab', 'switchTab', 'closeTab', 'wait',
  'listSessions', 'status', 'close',
]);

function directory(daemonDir) {
  return resolve(daemonDir ?? process.env.BLOODWRIGHT_DAEMON_DIR
    ?? join(process.env.XDG_RUNTIME_DIR || tmpdir(), 'bloodwright-' + (process.getuid?.() ?? 'user')));
}

async function checkDirectory(path) {
  const info = await lstat(path);
  if (!info.isDirectory() || (!windows && (info.uid !== process.getuid() || (info.mode & 0o077)))) {
    throw new Error('Daemon directory must be a private directory owned by the current user: ' + path);
  }
}

function unavailable(error) {
  return error.code === 'ENOENT' || error.code === 'ECONNREFUSED';
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
    return false;
  }
}

async function claim(dir, pidFile) {
  const lock = join(dir, 'daemon.claim');
  const deadline = Date.now() + 1_000;
  for (;;) {
    try {
      await mkdir(lock, { mode: 0o700 });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) throw new Error('Timed out claiming daemon directory: ' + dir);
      await delay(20);
    }
  }
  try {
    try {
      if (processAlive(Number(await readFile(pidFile, 'utf8')))) {
        throw new Error('Daemon already running in ' + dir);
      }
      await rm(pidFile, { force: true });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await writeFile(pidFile, String(process.pid), { mode: 0o600, flag: 'wx' });
  } finally {
    await rmdir(lock);
  }
}

function serializeResponse(response) {
  const ancestors = [];
  return JSON.stringify(response, function (_, value) {
    if (typeof value === 'bigint') return value.toString();
    if (typeof value !== 'object' || value === null) return value;
    while (ancestors.length && ancestors.at(-1) !== this) ancestors.pop();
    if (ancestors.includes(value)) return '[Circular]';
    ancestors.push(value);
    return value;
  });
}

function listen(server, options) {
  return new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(options, () => {
      server.off('error', reject);
      done();
    });
  });
}

export async function startDaemonServer({ daemonDir, idleTimeoutMs = 900_000 } = {}) {
  operationTimeout(idleTimeoutMs);
  const dir = directory(daemonDir);
  await mkdir(dir, { mode: 0o700, recursive: true });
  await checkDirectory(dir);
  const pidFile = join(dir, 'daemon.pid');
  const socketPath = join(dir, 'daemon.sock');
  const metadata = join(dir, 'daemon.json');
  await claim(dir, pidFile);

  const manager = new SessionManager();
  const token = windows ? randomUUID() : undefined;
  const sockets = new Set();
  let finished;
  let shutdown;
  let idle;
  let active = 0;
  const status = { running: true, pid: process.pid };

  function scheduleIdle() {
    clearTimeout(idle);
    if (!shutdown && !active && idleTimeoutMs) {
      idle = setTimeout(() => { stop().catch(() => {}); }, idleTimeoutMs);
      idle.unref();
    }
  }

  function closeSessions() {
    if (!shutdown) {
      clearTimeout(idle);
      finished = new Promise(done => server.close(done));
      shutdown = (async () => {
        try {
          await manager.closeAll();
        } finally {
          if (windows) await rm(metadata, { force: true });
          await rm(pidFile, { force: true });
        }
      })();
    }
    return shutdown;
  }

  async function stop() {
    try {
      await closeSessions();
    } finally {
      for (const socket of sockets) socket.destroy();
      await finished;
    }
  }

  async function reply(socket, line) {
    let id = null;
    let stopRequested = false;
    active++;
    scheduleIdle();
    try {
      const request = JSON.parse(line);
      id = request?.id ?? null;
      const { method, params = {} } = request;
      if ((typeof id !== 'string' && typeof id !== 'number') || typeof method !== 'string'
        || !params || typeof params !== 'object' || Array.isArray(params)) {
        throw new Error('Invalid daemon request');
      }
      if (windows && request.token !== token) throw new Error('Unauthorized daemon request');
      if (shutdown) throw new Error('Daemon is stopping');
      let result;
      if (method === 'daemonStatus') {
        result = status;
      } else if (method === 'daemonStop') {
        stopRequested = true;
        await closeSessions();
        result = { running: false };
      } else if (sessionMethods.has(method)) {
        result = await manager[method](params);
      } else {
        throw new Error('Unknown daemon method: ' + method);
      }
      socket.write(serializeResponse({ id, result: result ?? null }) + '\n');
    } catch (error) {
      socket.write(JSON.stringify({ id, error: { message: error.message } }) + '\n');
    } finally {
      active--;
      if (stopRequested) {
        for (const client of sockets) {
          if (client === socket) client.end();
          else client.destroy();
        }
      }
      scheduleIdle();
    }
  }

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.once('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.length > 1_048_576) return socket.destroy();
        void reply(socket, line);
      }
      if (buffer.length > 1_048_576) socket.destroy();
    });
  });

  try {
    if (!windows) await rm(socketPath, { force: true });
    await listen(server, windows ? { host: '127.0.0.1', port: 0 } : { path: socketPath });
    if (windows) {
      await writeFile(metadata, JSON.stringify({ port: server.address().port, token }), { mode: 0o600 });
    } else {
      await chmod(socketPath, 0o600);
    }
  } catch (error) {
    await stop();
    throw error;
  }
  scheduleIdle();
  return { ...status, daemonDir: dir, stop };
}

async function request(dir, method, params, timeout) {
  await checkDirectory(dir);
  let options = { path: join(dir, 'daemon.sock') };
  let token;
  if (windows) {
    const metadata = JSON.parse(await readFile(join(dir, 'daemon.json'), 'utf8'));
    options = { host: '127.0.0.1', port: metadata.port };
    token = metadata.token;
  }
  const id = randomUUID();
  const payload = JSON.stringify({ id, method, params, token }) + '\n';
  return new Promise((done, reject) => {
    const socket = createConnection(options);
    const timer = timeout && setTimeout(() => finish(new Error('Daemon request timed out: ' + method)), timeout);
    function finish(error, result) {
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else done(result);
    }
    let buffer = '';
    socket.setEncoding('utf8');
    socket.once('connect', () => socket.write(payload));
    socket.on('error', finish);
    socket.on('close', () => finish(new Error('Daemon disconnected before responding')));
    socket.on('data', (chunk) => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline === -1) return;
      try {
        const response = JSON.parse(buffer.slice(0, newline));
        if (response.id !== id) throw new Error('Mismatched daemon response');
        if (response.error) throw new Error(response.error.message);
        finish(null, response.result);
      } catch (error) {
        finish(error);
      }
    });
  });
}

export async function getDaemonStatus({ daemonDir } = {}) {
  try {
    return await request(directory(daemonDir), 'daemonStatus', {}, 1_000);
  } catch (error) {
    if (unavailable(error)) return { running: false };
    throw error;
  }
}

export async function ensureDaemon({ daemonDir, idleTimeoutMs } = {}) {
  if (idleTimeoutMs !== undefined) operationTimeout(idleTimeoutMs);
  const dir = directory(daemonDir);
  let status = await getDaemonStatus({ daemonDir: dir });
  if (status.running) return status;
  const args = [daemonFile, '--serve', dir];
  if (idleTimeoutMs !== undefined) args.push(String(idleTimeoutMs));
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore', windowsHide: true });
  let spawnError;
  child.on('error', error => { spawnError = error; });
  child.unref();
  const deadline = Date.now() + 5_000;
  do {
    if (spawnError) throw spawnError;
    await delay(30);
    status = await getDaemonStatus({ daemonDir: dir });
    if (status.running) return status;
  } while (Date.now() < deadline);
  throw new Error('Daemon did not start in ' + dir);
}

export async function sendDaemonRequest(method, params = {}, { daemonDir, autoStart = true, timeout } = {}) {
  const dir = directory(daemonDir);
  timeout = operationTimeout(timeout);
  try {
    return await request(dir, method, params, timeout);
  } catch (error) {
    if (!autoStart || !unavailable(error)) throw error;
  }
  await ensureDaemon({ daemonDir: dir });
  return request(dir, method, params, timeout);
}

export async function stopDaemon({ daemonDir } = {}) {
  try {
    await request(directory(daemonDir), 'daemonStop', {}, 30_000);
    return { stopped: true };
  } catch (error) {
    if (unavailable(error)) return { stopped: false };
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === daemonFile && process.argv[2] === '--serve') {
  const daemonDir = process.argv[3];
  const idleTimeoutMs = process.argv[4] === undefined ? undefined : Number(process.argv[4]);
  try {
    const daemon = await startDaemonServer({ daemonDir, idleTimeoutMs });
    const stop = () => daemon.stop().catch(error => {
      process.stderr.write(error.message + '\n');
      process.exitCode = 1;
    });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
