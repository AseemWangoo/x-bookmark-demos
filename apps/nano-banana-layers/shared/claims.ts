import type { Claim } from "./types.ts";

export const PUBLISHER_CLAIMS: Claim[] = [
  {
    source: "Google blog, 8 Dec 2026",
    text: "Recolor an asset with exact hex codes.",
    label: "publisher claim",
    cite: "https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/",
  },
  {
    source: "Google Cloud image editing docs",
    text: "Include HEX codes in the prompt, for example recolor the jacket to #1B4F9C.",
    label: "publisher claim",
    cite: "https://docs.cloud.google.com/gemini/platform/models/capabilities/gemini-edit-images",
  },
];
