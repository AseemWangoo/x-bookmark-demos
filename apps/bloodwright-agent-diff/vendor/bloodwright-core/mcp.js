import { createInterface } from 'node:readline';
import manifest from './package.json' with { type: 'json' };
import { SessionManager } from './session.js';

const protocolVersions = ['2024-11-05', '2025-03-26'];
const string = { type: 'string' };
const boolean = { type: 'boolean' };
const index = { type: 'integer', minimum: 0, description: 'Zero-based tab index.' };
const timeout = { type: 'integer', minimum: 0, maximum: 2_147_483_647, description: 'Milliseconds; 0 disables the timeout.' };
const selector = { ...string, description: 'A snapshot ref such as @e1, or a Playwright selector.' };

function tool(name, method, description, properties = {}, required = []) {
  return {
    method,
    definition: {
      name: 'browser_' + name,
      description,
      inputSchema: {
        type: 'object',
        properties: { ...properties, session: { ...string, description: 'Named browser session.' } },
        ...(required.length ? { required } : {}),
        additionalProperties: false,
      },
    },
  };
}

const tools = [
  tool('open', 'open', 'Open a URL in a new or existing browser session.', {
    url: string,
    engine: { ...string, enum: ['auto', 'blood', 'chromium'] },
    executablePath: string, cdpUrl: string, headless: boolean, lowMemory: boolean, timeout,
  }, ['url']),
  tool('snapshot', 'snapshot', 'Read an ARIA snapshot. Use refs such as @e1 in later actions.', {
    diff: { ...boolean, description: 'Return only changes since the last snapshot of this tab.' },
    interactive: { ...boolean, description: 'Show only interactive elements.' },
  }),
  tool('click', 'click', 'Click an element.', { target: selector }, ['target']),
  tool('fill', 'fill', 'Replace the value of an input.', { target: selector, value: string }, ['target', 'value']),
  tool('type', 'type', 'Type text into an element one key at a time.', { target: selector, text: string }, ['target', 'text']),
  tool('press', 'press', 'Press a key in a target or in the active page.', { key: string, target: selector }, ['key']),
  tool('hover', 'hover', 'Hover over an element.', { target: selector }, ['target']),
  tool('select', 'select', 'Select an option by value.', { target: selector, value: string }, ['target', 'value']),
  tool('text', 'text', 'Read visible text from an element or the page.', { target: selector }),
  tool('eval', 'eval', 'Evaluate a JavaScript expression in the active page.', { expression: string }, ['expression']),
  tool('screenshot', 'screenshot', 'Capture the active page as a PNG or save it to a path.', { path: string, fullPage: boolean }),
  tool('tabs', 'tabs', 'List tabs in a browser session.'),
  tool('new_tab', 'newTab', 'Open and activate a new tab.', { url: string }),
  tool('switch_tab', 'switchTab', 'Activate a tab by its zero-based index.', { index }, ['index']),
  tool('close_tab', 'closeTab', 'Close a tab by index, or close the active tab.', { index }),
  tool('back', 'back', 'Navigate back in the active tab.'),
  tool('forward', 'forward', 'Navigate forward in the active tab.'),
  tool('reload', 'reload', 'Reload the active tab.'),
  tool('wait', 'wait', 'Wait for a duration in milliseconds or until an element is visible.', {
    target: { anyOf: [selector, { type: 'integer', minimum: 0, maximum: 2_147_483_647 }] }, timeout,
  }, ['target']),
  tool('close', 'close', 'Close a browser session and all of its tabs.'),
];
const toolsByName = new Map(tools.map(entry => [entry.definition.name, entry]));

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matches(value, schema) {
  if (schema.anyOf) return schema.anyOf.some(option => matches(value, option));
  if (schema.type === 'integer') {
    return Number.isSafeInteger(value) && value >= schema.minimum && value <= (schema.maximum ?? Infinity);
  }
  return typeof value === schema.type && (!schema.enum || schema.enum.includes(value));
}

function validateArguments(args, schema) {
  if (!isRecord(args)) throw new Error('Tool arguments must be an object');
  for (const key of schema.required ?? []) {
    if (!Object.hasOwn(args, key)) throw new Error('Missing required tool argument: ' + key);
  }
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, key) || !matches(value, schema.properties[key])) {
      throw new Error('Invalid tool argument: ' + key);
    }
  }
}

function serialize(value) {
  const ancestors = [];
  return JSON.stringify(value ?? null, function (_, item) {
    if (typeof item === 'bigint') return item.toString();
    if (!item || typeof item !== 'object') return item;
    while (ancestors.length && ancestors.at(-1) !== this) ancestors.pop();
    if (ancestors.includes(item)) return '[Circular]';
    ancestors.push(item);
    return item;
  });
}

function textResult(text) {
  return { content: [{ type: 'text', text }] };
}

async function callTool(manager, defaults, params) {
  try {
    const entry = toolsByName.get(params?.name);
    if (!entry) throw new Error('Unknown tool: ' + (typeof params?.name === 'string' ? params.name : '(missing name)'));
    const { method, definition } = entry;
    const args = params.arguments === undefined ? {} : params.arguments;
    validateArguments(args, definition.inputSchema);
    const options = { session: defaults.defaultSession, timeout: defaults.defaultTimeout, ...args };
    if (method === 'open') {
      options.engine ??= defaults.defaultEngine;
      options.headless ??= defaults.defaultHeadless;
      options.cdpUrl ??= defaults.defaultCdpUrl;
    }
    const result = await manager[method](options);
    if (method === 'snapshot' || method === 'text') return textResult(result.text);
    if (method === 'screenshot') {
      if (result.base64 !== undefined) {
        return { content: [{ type: 'image', mimeType: 'image/png', data: result.base64 }] };
      }
      return textResult('Saved screenshot to ' + result.path);
    }
    return textResult(result === undefined ? 'OK' : serialize(result));
  } catch (error) {
    return { ...textResult(error instanceof Error ? error.message : String(error)), isError: true };
  }
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function dispatch(request, manager, defaults) {
  if (!isRecord(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string'
    || (Object.hasOwn(request, 'id') && typeof request.id !== 'string' && typeof request.id !== 'number')) {
    return rpcError(null, -32600, 'Invalid Request');
  }
  const { id, method, params } = request;
  if (id === undefined) return;
  let result;
  switch (method) {
    case 'initialize':
      result = {
        protocolVersion: protocolVersions.includes(params?.protocolVersion) ? params.protocolVersion : protocolVersions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'bloodwright', version: manifest.version },
      };
      break;
    case 'notifications/initialized':
    case 'ping':
      result = {};
      break;
    case 'tools/list':
      result = { tools: tools.map(entry => entry.definition) };
      break;
    case 'tools/call':
      result = await callTool(manager, defaults, params);
      break;
    default:
      return rpcError(id, -32601, 'Method not found');
  }
  return { jsonrpc: '2.0', id, result };
}

export function createMcpServer({
  sessionManager = new SessionManager(), defaults = {}, input = process.stdin, output = process.stdout,
} = {}) {
  const lines = createInterface({ input, terminal: false, crlfDelay: Infinity });
  const { promise: closed, resolve, reject } = Promise.withResolvers();
  let closing = false;
  let finished = false;
  let failure;

  function close() {
    if (closing) return closed;
    closing = true;
    lines.close();
    void Promise.resolve().then(() => sessionManager.closeAll()).catch(error => {
      failure ??= error;
    }).then(() => {
      finished = true;
      input.off('close', close);
      output.off('error', fail);
      if (failure) reject(failure);
      else resolve();
    });
    return closed;
  }

  function fail(error) {
    failure ??= error;
    close();
  }

  async function handle(line) {
    let request;
    try {
      request = JSON.parse(line);
    } catch {
      return rpcError(null, -32700, 'Parse error');
    }
    if (!Array.isArray(request)) return dispatch(request, sessionManager, defaults);
    if (!request.length) return rpcError(null, -32600, 'Invalid Request');
    const responses = (await Promise.all(request.map(item => dispatch(item, sessionManager, defaults)))).filter(Boolean);
    if (responses.length) return responses;
  }

  lines.on('line', line => {
    if (closing) return;
    void handle(line).then(response => {
      if (response && !finished) output.write(JSON.stringify(response) + '\n');
    }).catch(fail);
  });
  lines.once('close', close);
  lines.on('error', fail);
  input.once('close', close);
  output.on('error', fail);
  return { closed, close };
}

export function startMcpServer(options) {
  const server = createMcpServer(options);
  const stop = () => { server.close(); };
  const removeSignals = () => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  void server.closed.then(removeSignals, removeSignals);
  return server;
}
