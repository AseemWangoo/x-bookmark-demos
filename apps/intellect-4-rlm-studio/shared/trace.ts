import { z } from "zod";

import { REPLAY_LABEL } from "./labels.ts";

export const variableSnapSchema = z.object({
  name: z.string(),
  type: z.string(),
  repr: z.string(),
  label: z.string(),
});

export const usageSchema = z.object({
  prompt_tokens: z.number().optional(),
  completion_tokens: z.number().optional(),
  total_tokens: z.number().optional(),
  cost: z.number().optional(),
  prompt_tokens_details: z.object({ cached_tokens: z.number().optional() }).optional(),
  completion_tokens_details: z.object({ reasoning_tokens: z.number().optional() }).optional(),
});

const labeled = {
  t: z.number().nonnegative(),
  label: z.string().min(1),
};

export const traceEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("banner"),
    text: z.string(),
    ...labeled,
  }),
  z.object({
    type: z.literal("model"),
    agentId: z.string(),
    reasoning: z.string(),
    content: z.string().nullable(),
    finishReason: z.string(),
    usage: usageSchema.optional(),
    usageLabel: z.string().optional(),
    ...labeled,
  }),
  z.object({
    type: z.literal("kernel"),
    agentId: z.string(),
    step: z.number().int().positive(),
    code: z.string(),
    stdout: z.string(),
    stderr: z.string(),
    error: z.string().nullable(),
    durationMs: z.number().nonnegative(),
    kernelKind: z.enum(["python", "javascript"]),
    kernelLabel: z.string(),
    ...labeled,
  }),
  z.object({
    type: z.literal("variables"),
    agentId: z.string(),
    step: z.number().int().positive(),
    variables: z.array(variableSnapSchema),
    ...labeled,
  }),
  z.object({
    type: z.literal("spawn"),
    parentId: z.string(),
    childId: z.string(),
    name: z.string(),
    task: z.string(),
    ...labeled,
  }),
  z.object({
    type: z.literal("agent_status"),
    agentId: z.string(),
    name: z.string(),
    status: z.enum(["pending", "running", "done", "error", "merged"]),
    ...labeled,
  }),
  z.object({
    type: z.literal("merge"),
    childId: z.string(),
    parentId: z.string(),
    result: z.string(),
    ...labeled,
  }),
  z.object({
    type: z.literal("meter"),
    used: z.number().nonnegative(),
    budget: z.number().positive(),
    ...labeled,
  }),
  z.object({
    type: z.literal("compaction"),
    agentId: z.string(),
    before: z.number().nonnegative(),
    after: z.number().nonnegative(),
    budget: z.number().positive(),
    summary: z.string(),
    ...labeled,
  }),
  z.object({
    type: z.literal("final"),
    answer: z.string(),
    ...labeled,
  }),
]);

export const traceFixtureSchema = z.object({
  id: z.string(),
  presetId: z.string(),
  title: z.string(),
  source: z.literal("replay"),
  label: z.literal(REPLAY_LABEL),
  license: z.literal("Generated for this demo, CC0"),
  events: z.array(traceEventSchema).min(1),
});

export type VariableSnap = z.infer<typeof variableSnapSchema>;
export type TraceEvent = z.infer<typeof traceEventSchema>;
export type TraceFixture = z.infer<typeof traceFixtureSchema>;
export type UsageInfo = z.infer<typeof usageSchema>;

export function parseFixture(raw: unknown): TraceFixture {
  return traceFixtureSchema.parse(raw);
}

export function fixtureItems(fixture: TraceFixture): Array<{ kind: string; label: string }> {
  const items: Array<{ kind: string; label: string }> = [
    { kind: "trace", label: fixture.label },
  ];
  for (const event of fixture.events) {
    items.push({ kind: event.type, label: event.label });
    switch (event.type) {
      case "kernel":
        items.push({ kind: "kernel_step", label: event.label });
        break;
      case "variables":
        for (const variable of event.variables) {
          items.push({ kind: "variable", label: variable.label });
        }
        break;
      case "compaction":
        items.push({ kind: "compaction_event", label: event.label });
        break;
      case "spawn":
      case "merge":
      case "agent_status":
        items.push({ kind: "subagent_node", label: event.label });
        break;
      case "banner":
      case "model":
      case "meter":
      case "final":
        break;
      default: {
        const _exhaustive: never = event;
        return _exhaustive;
      }
    }
  }
  return items;
}

export function assertReplayLabels(fixture: TraceFixture): void {
  for (const item of fixtureItems(fixture)) {
    if (item.label !== REPLAY_LABEL) {
      throw new Error(`Replay item ${item.kind} is labeled "${item.label}", expected "${REPLAY_LABEL}".`);
    }
  }
}

export function eventsInReplayOrder(fixture: TraceFixture): TraceEvent[] {
  return [...fixture.events].sort((a, b) => a.t - b.t);
}
