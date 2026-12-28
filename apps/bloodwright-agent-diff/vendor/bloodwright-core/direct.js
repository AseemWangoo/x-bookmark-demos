import { EventEmitter } from 'node:events';
import { launchBrowser, operationTimeout } from './launcher.js';

const maxDiscoveryBytes = 65_536;

function endpointUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Expected a valid CDP URL');
  }
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error('CDP URL must use HTTP(S) or WS(S) without user information or a fragment');
  }
  return url;
}

async function discoveryPayload(body) {
  if (!body) throw new Error('CDP discovery returned invalid JSON');
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';
  let complete = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxDiscoveryBytes) throw new Error('CDP discovery response was too large');
      json += decoder.decode(value, { stream: true });
    }
    complete = true;
    return JSON.parse(json + decoder.decode());
  } finally {
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function discoverWebSocket(input, timeout) {
  const url = endpointUrl(input);
  if (url.protocol === 'ws:' || url.protocol === 'wss:') return url;
  url.pathname = url.pathname.replace(/\/$/, '') + '/json/version';
  const response = await fetch(url, {
    redirect: 'error',
    signal: timeout ? AbortSignal.timeout(timeout) : undefined,
  }).catch(() => { throw new Error('CDP HTTP discovery failed'); });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('CDP discovery returned HTTP ' + response.status);
  }
  const payload = await discoveryPayload(response.body).catch(() => {
    throw new Error('CDP discovery returned invalid or oversized JSON');
  });
  const ws = endpointUrl(payload?.webSocketDebuggerUrl);
  if (ws.protocol !== 'ws:' && ws.protocol !== 'wss:') throw new Error('CDP discovery did not return a WebSocket URL');
  if (url.protocol === 'https:' && ws.protocol !== 'wss:') throw new Error('HTTPS discovery returned an insecure WebSocket URL');
  if (ws.hostname !== url.hostname || (ws.port || (ws.protocol === 'wss:' ? '443' : '80'))
      !== (url.port || (url.protocol === 'https:' ? '443' : '80'))) {
    throw new Error('CDP discovery returned a different WebSocket host or port');
  }
  return ws;
}

async function openWebSocket(url, timeout) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = timeout ? setTimeout(() => fail('CDP WebSocket connection timed out'), timeout) : undefined;
    function cleanup() {
      clearTimeout(timer);
      socket.removeEventListener('open', open);
      socket.removeEventListener('error', error);
      socket.removeEventListener('close', error);
    }
    function fail(message) {
      cleanup();
      socket.close();
      reject(new Error(message));
    }
    function error() {
      fail('CDP WebSocket connection failed');
    }
    function open() {
      cleanup();
      resolve(socket);
    }
    socket.addEventListener('open', open);
    socket.addEventListener('error', error);
    socket.addEventListener('close', error);
  });
}

export class CDPClient extends EventEmitter {
  #socket;
  #timeout;
  #pending = new Map();
  #id = 0;
  #finished = false;
  #local;

  constructor(socket, timeout, local) {
    super();
    this.#socket = socket;
    this.#timeout = timeout;
    this.#local = local;
    socket.addEventListener('message', ({ data }) => this.#handle(data));
    socket.addEventListener('error', () => this.#finish('CDP WebSocket failed'));
    socket.addEventListener('close', () => this.#finish('CDP WebSocket closed'));
  }

  get pid() {
    return this.#local?.pid;
  }

  #finish(reason) {
    if (this.#finished) return;
    this.#finished = true;
    for (const { timer, reject } of this.#pending.values()) {
      clearTimeout(timer);
      reject(new Error(reason));
    }
    this.#pending.clear();
    this.#socket.close();
    if (this.#local) void this.#local.close().catch(() => {});
    this.emit('disconnect');
  }

  #handle(data) {
    let message;
    try {
      if (typeof data !== 'string') throw new Error();
      message = JSON.parse(data);
      if (!message || typeof message !== 'object' || Array.isArray(message)) throw new Error();
    } catch {
      this.#finish('Invalid CDP message');
      return;
    }
    if (typeof message.id === 'number') {
      const pending = this.#pending.get(message.id);
      if (!pending) return;
      this.#pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) {
        const error = new Error(typeof message.error.message === 'string' ? message.error.message : 'CDP command failed');
        if (typeof message.error.code === 'number') error.code = message.error.code;
        pending.reject(error);
      } else {
        pending.resolve(message.result ?? {});
      }
    } else if (typeof message.method === 'string') {
      this.emit('event', message);
    }
  }

  async send(method, params = {}, sessionId) {
    if (this.#finished || this.#socket.readyState !== WebSocket.OPEN) throw new Error('CDP client is closed');
    const id = ++this.#id;
    const payload = JSON.stringify({ id, method, params, sessionId });
    return new Promise((resolve, reject) => {
      const timer = this.#timeout ? setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error('CDP command timed out: ' + method));
      }, this.#timeout) : undefined;
      this.#pending.set(id, { resolve, reject, timer });
      try {
        this.#socket.send(payload);
      } catch (error) {
        this.#pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  async close() {
    this.#finish('CDP client is closed');
    await this.#local?.close();
  }
}

async function connect(endpoint, timeout, local) {
  const url = await discoverWebSocket(endpoint, timeout);
  const socket = await openWebSocket(url, timeout);
  return new CDPClient(socket, timeout, local);
}

export async function connectDirect(endpoint, { timeout } = {}) {
  return connect(endpoint, operationTimeout(timeout));
}

export async function launchDirect(options = {}) {
  const timeout = operationTimeout(options.timeout);
  if (options.cdpUrl !== undefined) return connect(options.cdpUrl, timeout);
  const local = await launchBrowser(options);
  try {
    return await connect(local.endpoint, timeout, local);
  } catch (error) {
    await local.close();
    throw error;
  }
}
