import { z } from "zod";

import { SPEECH_EAGERNESS, VOICES } from "./labels.ts";

const voiceIds = VOICES.map((voice) => voice.id) as [string, ...string[]];

export const sessionRequestSchema = z.object({
  sdp: z.string().trim().min(1).max(60_000),
  eagerness: z.enum(SPEECH_EAGERNESS).default("medium"),
  voice: z.enum(voiceIds).default("marin"),
});

export type SessionRequest = z.infer<typeof sessionRequestSchema>;

export const liveCreateResponseSchema = z.object({
  session: z.object({
    id: z.string().min(1),
  }),
  transport: z.object({
    type: z.literal("webrtc").optional(),
    sdp: z.string().min(1),
  }),
});
