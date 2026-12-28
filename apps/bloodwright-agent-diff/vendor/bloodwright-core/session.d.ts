import type { LaunchOptions } from './direct.js';

export interface SessionOptions {
  session?: string;
}

interface TimedOptions extends SessionOptions {
  timeout?: number;
}

interface TargetOptions extends TimedOptions {
  target: string;
}

export interface OpenOptions extends SessionOptions,
  Pick<LaunchOptions, 'engine' | 'executablePath' | 'cdpUrl' | 'headless' | 'lowMemory' | 'timeout'> {
  url: string;
}

export interface PageInfo {
  url: string;
  title: string;
  tabIndex: number;
}

export interface SessionSnapshot {
  session: string;
  url: string;
  title: string;
  text: string;
  isDiff: boolean;
  changed: boolean;
  refsCount: number;
}

type SessionPage = PageInfo & { session: string };

export class SessionManager {
  open(options: OpenOptions): Promise<SessionPage>;
  snapshot(options?: SessionOptions & { diff?: boolean; interactive?: boolean }): Promise<SessionSnapshot>;
  click(options: TargetOptions): Promise<void>;
  fill(options: TargetOptions & { value: string }): Promise<void>;
  type(options: TargetOptions & { text: string }): Promise<void>;
  press(options: TimedOptions & { target?: string; key: string }): Promise<void>;
  hover(options: TargetOptions): Promise<void>;
  select(options: TargetOptions & { value: string }): Promise<string[]>;
  text(options?: TimedOptions & { target?: string }): Promise<{ text: string }>;
  eval(options: SessionOptions & { expression: string }): Promise<{ value: unknown }>;
  screenshot(options?: TimedOptions & { path?: string; fullPage?: boolean }): Promise<{ path: string } | { base64: string }>;
  back(options?: TimedOptions): Promise<SessionPage>;
  forward(options?: TimedOptions): Promise<SessionPage>;
  reload(options?: TimedOptions): Promise<SessionPage>;
  tabs(options?: SessionOptions): Promise<{ session: string; tabs: (PageInfo & { active: boolean })[] }>;
  newTab(options?: TimedOptions & { url?: string }): Promise<SessionPage>;
  switchTab(options: SessionOptions & { index: number }): Promise<SessionPage>;
  closeTab(options?: SessionOptions & { index?: number }): Promise<{ session: string; tabIndex: number }>;
  wait(options: TimedOptions & { target: number | string }): Promise<void>;
  listSessions(): string[];
  status(options?: SessionOptions): Promise<{
    session: string; open: boolean; tabs: number; url: string | null; title: string | null; tabIndex: number | null;
  }>;
  close(options?: SessionOptions): Promise<{ session: string; closed: boolean }>;
  closeAll(): Promise<void>;
}
