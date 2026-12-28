#!/usr/bin/env node
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ensureDaemon, getDaemonStatus, sendDaemonRequest, stopDaemon } from './daemon.js';
import { operationTimeout } from './launcher.js';
import { startMcpServer } from './mcp.js';
import manifest from './package.json' with { type: 'json' };

const { version } = manifest;

const help = `Usage: bloodwright [global options] <command>

  open <url> [--engine auto|blood|chromium] [--headed] [--cdp-url <url>]
  snapshot [--diff|-d] [--interactive|-i]
  click <target>           fill <target> <value>   type <target> <text>
  press [target] <key>     hover <target>          select <target> <value>
  text [target]            eval <expression>       screenshot [path] [--full-page]
  back | forward | reload
  tabs | tab new [url] | tab switch <index> | tab close [index]
  wait <ms-or-selector>
  status | sessions | close
  daemon start | stop | status
  mcp [--engine auto|blood|chromium] [--headed] [--cdp-url <url>]

Targets can be snapshot refs (@e1 or e1) or Playwright selectors. Tab indexes are zero-based.
Global options: --session, -s <name>  --json  --timeout <ms>  --daemon-dir <dir>
                --help, -h            --version, -v`;

const commands = {
  open: [1, 1],
  snapshot: [0, 0],
  click: [1, 1],
  fill: [2, 2],
  type: [2, 2],
  press: [1, 2],
  hover: [1, 1],
  select: [2, 2],
  text: [0, 1],
  eval: [1, 1],
  screenshot: [0, 1],
  back: [0, 0],
  forward: [0, 0],
  reload: [0, 0],
  tabs: [0, 0],
  wait: [1, 1],
  status: [0, 0],
  sessions: [0, 0, 'listSessions'],
  close: [0, 0],
  mcp: [0, 0],
  'tab new': [0, 1, 'newTab'],
  'tab switch': [1, 1, 'switchTab'],
  'tab close': [0, 1, 'closeTab'],
  'daemon start': [0, 0],
  'daemon stop': [0, 0],
  'daemon status': [0, 0],
};

const browserOptions = ['engine', 'headed', 'cdp-url'];
const commandOptions = {
  open: browserOptions,
  mcp: browserOptions,
  snapshot: ['diff', 'interactive'],
  screenshot: ['full-page'],
};

function tabIndex(value) {
  if (value === undefined) return;
  const index = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(index)) throw new Error('Tab index must be a non-negative integer');
  return index;
}

function parameters(method, [first, second], options) {
  switch (method) {
    case 'open':
      return { url: first, engine: options.engine, headless: options.headed ? false : undefined, cdpUrl: options['cdp-url'] };
    case 'snapshot': return { diff: options.diff, interactive: options.interactive };
    case 'fill':
    case 'select': return { target: first, value: second };
    case 'type': return { target: first, text: second };
    case 'press': return second === undefined ? { key: first } : { target: first, key: second };
    case 'click':
    case 'hover':
    case 'text':
    case 'wait': return { target: first };
    case 'eval': return { expression: first };
    case 'screenshot': return { path: first === undefined ? undefined : resolve(first), fullPage: options['full-page'] };
    case 'newTab': return { url: first };
    case 'switchTab':
    case 'closeTab': return { index: tabIndex(first) };
    default: return {};
  }
}

function humanOutput(method, result) {
  switch (method) {
    case 'snapshot':
    case 'text': return result.text;
    case 'eval': return typeof result.value === 'string' ? result.value : JSON.stringify(result.value ?? null);
    case 'screenshot': return result.path ?? result.base64;
    case 'tabs': return result.tabs.map(tab => `${tab.active ? '*' : ' '} ${tab.tabIndex} ${tab.url}`).join('\n');
    case 'listSessions': return result.length ? result.join('\n') : '(no sessions)';
    case 'status': return result.open ? `${result.session}: ${result.url ?? '(no tabs)'}` : `${result.session}: closed`;
    case 'close': return result.closed ? `Closed ${result.session}` : `${result.session}: closed`;
    case 'daemon start':
    case 'daemon status': return result.running ? `Daemon running (PID ${result.pid})` : 'Daemon not running';
    case 'daemon stop': return result.stopped ? 'Daemon stopped' : 'Daemon not running';
    default: return result?.url ?? 'ok';
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      session: { type: 'string', short: 's' },
      json: { type: 'boolean' },
      timeout: { type: 'string' },
      'daemon-dir': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      engine: { type: 'string' },
      headed: { type: 'boolean' },
      'cdp-url': { type: 'string' },
      diff: { type: 'boolean', short: 'd' },
      interactive: { type: 'boolean', short: 'i' },
      'full-page': { type: 'boolean' },
    },
  });
  if (values.help || (!positionals.length && !values.version)) {
    process.stdout.write(help + '\n');
    return;
  }
  if (values.version) {
    process.stdout.write((values.json ? JSON.stringify({ version }) : version) + '\n');
    return;
  }

  const [verb, ...args] = positionals;
  const command = verb === 'tab' || verb === 'daemon' ? verb + ' ' + (args.shift() ?? '') : verb;
  if (!Object.hasOwn(commands, command)) throw new Error('Unknown command: ' + command.trim());
  const [min, max, method = command] = commands[command];
  if (args.length < min || args.length > max) throw new Error('Incorrect number of arguments for ' + command);
  for (const flags of Object.values(commandOptions)) {
    for (const flag of flags) {
      if (values[flag] !== undefined && !commandOptions[command]?.includes(flag)) {
        throw new Error('--' + flag + ' is not valid for ' + command);
      }
    }
  }
  if (values.engine !== undefined && !['auto', 'blood', 'chromium'].includes(values.engine)) {
    throw new Error('Engine must be auto, blood, or chromium');
  }
  let timeout;
  if (values.timeout !== undefined) {
    if (!/^\d+$/.test(values.timeout)) throw new Error('Timeout must be a non-negative integer in milliseconds');
    timeout = operationTimeout(Number(values.timeout));
  }
  const daemonDir = values['daemon-dir'];
  let result;
  switch (command) {
    case 'mcp':
      await startMcpServer({
        defaults: {
          defaultEngine: values.engine, defaultHeadless: values.headed ? false : undefined,
          defaultCdpUrl: values['cdp-url'], defaultSession: values.session, defaultTimeout: timeout,
        },
      }).closed;
      return;
    case 'daemon start': result = await ensureDaemon({ daemonDir }); break;
    case 'daemon stop': result = await stopDaemon({ daemonDir }); break;
    case 'daemon status': result = await getDaemonStatus({ daemonDir }); break;
    default:
      result = await sendDaemonRequest(method, {
        ...parameters(method, args, values), session: values.session, timeout,
      }, { daemonDir, timeout });
  }
  process.stdout.write((values.json ? JSON.stringify(result) : humanOutput(method, result)) + '\n');
}

try {
  await main();
} catch (error) {
  process.stderr.write('bloodwright: ' + error.message.split('\n')[0] + '\n');
  process.exitCode = 1;
}
