import type { MediaKind, OfficialMime, ToolName } from "./types.ts";

export type ScriptedCall =
  | { name: "sliceClip"; args: { start: number; end: number }; label: string; callId: string }
  | { name: "extractAudio"; args: { start?: number; end?: number }; label: string; callId: string }
  | { name: "getPage"; args: { n: number }; label: string; callId: string };

export type Fixture = {
  id: string;
  kind: MediaKind;
  title: string;
  mimeType: OfficialMime;
  src: string;
  poster?: string;
  captions?: string;
  file: string;
  durationSec?: number;
  pageCount?: number;
  transcript?: string;
  question: string;
  answer: string;
  calls: ScriptedCall[];
};

export const FIXTURES: readonly Fixture[] = [
  {
    id: "pricing-talk",
    kind: "video",
    title: "Pricing talk",
    mimeType: "video/mp4",
    src: "/fixtures/pricing-talk.mp4",
    poster: "/fixtures/pricing-poster.jpg",
    captions: "/fixtures/pricing-talk.vtt",
    file: "pricing-talk.mp4",
    durationSec: 8.5,
    transcript: "Silence, then at 0:04: “Pricing is three dollars per million input tokens.”",
    question: "when does the speaker mention pricing?",
    answer: "The speaker mentions pricing at 0:04, in the 4.0s–8.5s slice.",
    calls: [
      { name: "sliceClip", args: { start: 0, end: 4 }, label: "Opening, before pricing.", callId: "rec-slice-open" },
      { name: "sliceClip", args: { start: 4, end: 8.5 }, label: "Pricing line.", callId: "rec-slice-pricing" },
      {
        name: "extractAudio",
        args: { start: 4, end: 8.5 },
        label: "Audio layer of the pricing line.",
        callId: "rec-audio-pricing",
      },
    ],
  },
  {
    id: "pricing-note",
    kind: "audio",
    title: "Pricing note",
    mimeType: "audio/wav",
    src: "/fixtures/pricing-note.wav",
    file: "pricing-note.wav",
    durationSec: 7.5,
    transcript: "Silence, then at 0:04: “The pricing figure is twelve dollars.”",
    question: "when does the speaker mention pricing?",
    answer: "The speaker mentions pricing at 0:04 (4.0s).",
    calls: [
      { name: "extractAudio", args: { start: 0, end: 4 }, label: "Before the pricing line.", callId: "rec-note-before" },
      { name: "extractAudio", args: { start: 4, end: 7.5 }, label: "Pricing line.", callId: "rec-note-pricing" },
    ],
  },
  {
    id: "chart-deck",
    kind: "pdf",
    title: "Chart deck",
    mimeType: "application/pdf",
    src: "/fixtures/chart-deck.pdf",
    file: "chart-deck.pdf",
    pageCount: 3,
    question: "which slide shows the chart?",
    answer: "The chart is on page 2. Page 1 is the agenda.",
    calls: [
      { name: "getPage", args: { n: 1 }, label: "Agenda page.", callId: "rec-page-1" },
      { name: "getPage", args: { n: 2 }, label: "Revenue chart page.", callId: "rec-page-2" },
    ],
  },
];

export function fixtureById(id: string): Fixture | undefined {
  return FIXTURES.find((fixture) => fixture.id === id);
}

export function toolNames(): ToolName[] {
  return ["sliceClip", "extractAudio", "getPage"];
}
