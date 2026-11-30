import { fixtureById, type Fixture, type ScriptedCall } from "../shared/catalog.ts";
import { normalizeQuestion, parseCitations } from "../shared/citations.ts";
import { MODEL_ID, RECORDED_BANNER, type AskView, type MediaView, type TraceEvent } from "../shared/types.ts";
import { INLINE_REQUEST_BUDGET_BYTES, type LoadedMedia } from "./media.ts";
import { runScriptedCall, type CarrierOptions } from "./tools.ts";

const RECORDED_LIMIT = 4 * 1024 * 1024;

export async function recordedAsk(media: LoadedMedia, question: string, fixture?: Fixture): Promise<AskView> {
  const options: CarrierOptions = { inlineByteLimit: Math.min(RECORDED_LIMIT, INLINE_REQUEST_BUDGET_BYTES) };
  const matched = fixture && normalizeQuestion(question) === normalizeQuestion(fixture.question);
  const calls: ScriptedCall[] = fixture
    ? fixture.calls
    : [fallbackCall(media)];
  const trace: TraceEvent[] = [];
  for (const call of calls) {
    trace.push(await runScriptedCall(media, call, options));
  }
  const answer = matched && fixture ? fixture.answer : recordedFallback(fixture);
  return {
    mode: "recorded",
    banner: RECORDED_BANNER,
    answer,
    citations: parseCitations(answer),
    trace,
    media: mediaView(media),
    fallback: null,
    model: MODEL_ID,
  };
}

function recordedFallback(fixture: Fixture | undefined): string {
  if (!fixture) {
    return "Recorded demo mode does not call Gemini. The trace is a local tool result for this file, not a model answer. Load a fixture question for a canned trace, or use live mode with a paid key.";
  }
  return `Recorded demo mode replays the fixture inspection for “${fixture.question}”. It does not call Gemini, so this is not an answer to a different question.`;
}

function fallbackCall(media: LoadedMedia): ScriptedCall {
  if (media.kind === "pdf") {
    return { name: "getPage", args: { n: 1 }, label: "First page of the upload.", callId: "upload-page-1" };
  }
  if (media.kind === "audio") {
    const end = media.durationSec && media.durationSec > 0.5 ? Math.min(media.durationSec, 4) : undefined;
    return end
      ? { name: "extractAudio", args: { start: 0, end }, label: "Opening of the upload.", callId: "upload-audio" }
      : { name: "extractAudio", args: {}, label: "Upload audio.", callId: "upload-audio" };
  }
  const end = media.durationSec && media.durationSec > 0.5 ? Math.min(media.durationSec, 2) : 2;
  return { name: "sliceClip", args: { start: 0, end }, label: "Opening of the upload.", callId: "upload-slice" };
}

export function mediaView(media: LoadedMedia): MediaView {
  return {
    id: media.id,
    kind: media.kind,
    mimeType: media.mimeType,
    title: media.title,
    src: media.src,
    poster: media.poster,
    captions: media.captions,
    durationSec: media.durationSec,
    pageCount: media.pageCount,
    transcript: media.transcript,
  };
}

export function cannedFixture(id: string | undefined): Fixture | undefined {
  if (!id) return undefined;
  return fixtureById(id);
}
