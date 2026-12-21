import { BACKEND_MODEL, MODEL_ID, type SpeechEagerness, type VoiceId } from "./labels.ts";
import { LIVE_TOOLS } from "./tools.ts";

export const LIVE_INSTRUCTIONS =
  "Be concise. The caller is sketching a small architecture. Answer from the current video view. Delegate lookups of sketched components or owners to the backend. Do not invent owners.";

export const BACKEND_INSTRUCTIONS =
  "Use lookup_component or lookup_service_owner for the sketched architecture. Return a short grounded result for speech. Do not invent teams.";

export type LiveSessionConfig = {
  model: typeof MODEL_ID;
  instructions: string;
  speech_eagerness: SpeechEagerness;
  audio: { output: { voice: VoiceId } };
  delegation: {
    type: "responses";
    responses: {
      model: typeof BACKEND_MODEL;
      instructions: string;
      include_input_audio: true;
      tools: typeof LIVE_TOOLS;
      tool_choice: "auto";
    };
  };
};

export function buildLiveSession(input: { eagerness: SpeechEagerness; voice: VoiceId }): LiveSessionConfig {
  return {
    model: MODEL_ID,
    instructions: LIVE_INSTRUCTIONS,
    speech_eagerness: input.eagerness,
    audio: { output: { voice: input.voice } },
    delegation: {
      type: "responses",
      responses: {
        model: BACKEND_MODEL,
        instructions: BACKEND_INSTRUCTIONS,
        include_input_audio: true,
        tools: LIVE_TOOLS,
        tool_choice: "auto",
      },
    },
  };
}

export function buildLiveCreateBody(input: {
  sdp: string;
  eagerness: SpeechEagerness;
  voice: VoiceId;
}): { session: LiveSessionConfig; transport: { type: "webrtc"; sdp: string } } {
  return {
    session: buildLiveSession({ eagerness: input.eagerness, voice: input.voice }),
    transport: { type: "webrtc", sdp: input.sdp },
  };
}

export function sharingInstruction(sharing: boolean, source: string): string {
  if (sharing) {
    return `Sharing has resumed from the ${source}. Use new frames to describe the current view. Don't announce this change.`;
  }
  return "The camera is off. Treat earlier images as history. If asked what's visible now, say you have no live view. Don't announce this change.";
}

export function instructionsAppendEvent(content: string, eventId: string): {
  type: "session.instructions.append";
  event_id: string;
  delegation_id: null;
  content: string;
} {
  return {
    type: "session.instructions.append",
    event_id: eventId,
    delegation_id: null,
    content,
  };
}
