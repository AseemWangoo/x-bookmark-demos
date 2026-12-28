export interface DaemonOptions {
  daemonDir?: string;
}

export interface DaemonStartOptions extends DaemonOptions {
  idleTimeoutMs?: number;
}

export type DaemonStatus = { running: true; pid: number } | { running: false };

export function startDaemonServer(options?: DaemonStartOptions): Promise<{
  running: true;
  pid: number;
  daemonDir: string;
  stop(): Promise<void>;
}>;
export function ensureDaemon(options?: DaemonStartOptions): Promise<Extract<DaemonStatus, { running: true }>>;
export function sendDaemonRequest<Result = unknown>(
  method: string,
  params?: Record<string, unknown>,
  options?: DaemonOptions & { autoStart?: boolean; timeout?: number },
): Promise<Result>;
export function stopDaemon(options?: DaemonOptions): Promise<{ stopped: boolean }>;
export function getDaemonStatus(options?: DaemonOptions): Promise<DaemonStatus>;
