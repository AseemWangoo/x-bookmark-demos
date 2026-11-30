export const MODEL_ID = "gemini-4-neon" as const;
export const SDK_PIN = "@google/genai@3.6.1" as const;
export const RECORDED_BANNER = "Recorded demo mode" as const;
export const FREE_TIER_LABEL = "Neon is not on the Gemini API Free tier" as const;
export const AUTH_LABEL = "not Antigravity / not OAuth" as const;
export const RUN_COMMAND = "cd apps/neon-clip-detective && bun install && bun run dev" as const;

export type ThinkingLevel = "low" | "medium" | "high";
export type MediaKind = "video" | "audio" | "pdf";
export type ToolName = "sliceClip" | "extractAudio" | "getPage";
export type OfficialMime = "video/mp4" | "audio/wav" | "audio/mpeg" | "application/pdf";

export type TextBlock = { type: "text"; text: string };

export type VideoBlock = {
  type: "video";
  mime_type: "video/mp4";
  data?: string;
  uri?: string;
  processing: {
    type: "static";
    start_offset: string;
    end_offset: string;
    content_layers?: Array<"frames" | "audio" | "transcript">;
  };
};

export type AudioBlock = {
  type: "audio";
  mime_type: "audio/wav" | "audio/mpeg";
  data?: string;
  uri?: string;
  processing?: {
    type: "static";
    start_offset?: string;
    end_offset?: string;
  };
};

export type DocumentBlock = {
  type: "document";
  mime_type: "application/pdf";
  data?: string;
  uri?: string;
  processing: {
    type: "static";
    page_options: { start_page: number; end_page: number };
  };
};

export type FunctionResultBlock = TextBlock | VideoBlock | AudioBlock | DocumentBlock;

export type FunctionResultStep = {
  type: "function_result";
  name: string;
  call_id: string;
  is_error?: boolean;
  result: FunctionResultBlock[];
};

export type Citation =
  | { kind: "time"; label: string; seconds: number; start: number; end: number }
  | { kind: "page"; label: string; page: number; start: number; end: number };

export type TraceEvent = {
  name: ToolName;
  args: Record<string, number>;
  label: string;
  functionResult: FunctionResultStep;
};

export type MediaView = {
  id: string;
  kind: MediaKind;
  mimeType: OfficialMime;
  title: string;
  src: string;
  poster?: string;
  captions?: string;
  durationSec?: number;
  pageCount?: number;
  transcript?: string;
};

export type AskView = {
  mode: "recorded" | "live";
  banner: string;
  answer: string;
  citations: Citation[];
  trace: TraceEvent[];
  media: MediaView;
  fallback: string | null;
  model: typeof MODEL_ID;
};

export type ModePayload = {
  defaultMode: "recorded";
  liveAvailable: boolean;
  model: typeof MODEL_ID;
  sdk: typeof SDK_PIN;
  thinkingLevel: ThinkingLevel;
  freeTier: false;
  antigravity: false;
  oauth: false;
  demo: boolean;
  run: typeof RUN_COMMAND;
  recordedBanner: typeof RECORDED_BANNER;
  freeTierLabel: typeof FREE_TIER_LABEL;
  authLabel: typeof AUTH_LABEL;
};

export type AnswerSegment =
  | { type: "text"; text: string }
  | { type: "citation"; citation: Citation };
