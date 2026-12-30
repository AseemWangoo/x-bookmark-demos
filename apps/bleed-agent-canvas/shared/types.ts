import type { FixtureKind } from "./labels.ts";

export type ModeResponse = {
  mode: "live" | "replay";
  model: string | null;
  bleed: {
    installed: boolean;
    version: string;
    platformOk: boolean;
    message: string | null;
  };
  chrome: boolean;
  fixture: {
    kind: FixtureKind;
    label: string;
    brief: string;
    recordedAtIst: string;
    renderer: string | null;
  };
};

export type ToolCallEvent = {
  type: "tool_call";
  index: number;
  name: string;
  args: Record<string, unknown>;
  source: "model" | "server" | "script";
};

export type ToolResultEvent = {
  type: "tool_result";
  index: number;
  name: string;
  durationMs: number;
  summary: string;
  imageDataUrl?: string;
  renderer?: string;
};

export type RunEvent =
  | { type: "start"; mode: "live" | "replay"; label: string; brief: string }
  | ToolCallEvent
  | ToolResultEvent
  | {
      type: "render";
      pngDataUrl: string;
      renderer: string;
      width: number;
      height: number;
    }
  | { type: "export"; html: string; react: string; standaloneHtml: string }
  | { type: "bleed"; filename: string; downloadPath: string }
  | { type: "done"; label: string }
  | { type: "error"; message: string };

export type FixtureCall = {
  name: string;
  args: Record<string, unknown>;
  durationMs: number;
  summary: string;
  source: "script" | "server";
  imageFile?: string;
  renderer?: string;
};

export type FixtureSession = {
  kind: FixtureKind;
  brief: string;
  recordedAt: string;
  recordedAtIst: string;
  bleedVersion: string;
  renderer: string;
  model: string | null;
  calls: FixtureCall[];
  outputs: {
    renderFile: string;
    htmlCodeFile: string;
    reactCodeFile: string;
    standaloneHtmlFile: string;
    bleedFile: string;
    width: number;
    height: number;
  };
};

export type RunOutputs = {
  png: Uint8Array;
  pngMime: string;
  renderer: string;
  width: number;
  height: number;
  html: string;
  react: string;
  standaloneHtml: string;
  bleedBytes: Uint8Array;
  bleedFilename: string;
};
