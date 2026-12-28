import type { Readable, Writable } from 'node:stream';
import type { OpenOptions, SessionManager } from './session.js';

export interface McpDefaults {
  defaultEngine?: OpenOptions['engine'];
  defaultHeadless?: boolean;
  defaultCdpUrl?: string;
  defaultSession?: string;
  defaultTimeout?: number;
}

export interface McpOptions {
  sessionManager?: SessionManager;
  defaults?: McpDefaults;
  input?: Readable;
  output?: Writable;
}

export interface McpServer {
  readonly closed: Promise<void>;
  close(): Promise<void>;
}

export function createMcpServer(options?: McpOptions): McpServer;
export function startMcpServer(options?: McpOptions): McpServer;
