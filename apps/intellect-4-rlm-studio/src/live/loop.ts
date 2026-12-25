import { compactedContext, estimateTokens } from "../../shared/compaction.ts";
import { HARNESS_LABEL, LIVE_LABEL, USAGE_LIVE_LABEL, type Effort } from "../../shared/labels.ts";
import { DEMO_BUDGET_TOKENS, canCompact, canSpawn, checkLoopLimits, limitMessage, type LoopCounters } from "../../shared/limits.ts";
import {
  assistantTurnForLoop,
  callOpenRouter,
  toolResultMessage,
  type ChatMessage,
  type LiveFailure,
} from "../../shared/openrouter.ts";
import { systemPrompt, userPrompt } from "../../shared/prompt.ts";
import type { Preset } from "../../shared/presets.ts";
import type { TraceEvent } from "../../shared/trace.ts";
import { parseToolArguments } from "../../shared/tools.ts";
import { execKernel, killKernel } from "./kernel.ts";

export type LiveRunResult =
  | { ok: true; events: TraceEvent[] }
  | { ok: false; failure: LiveFailure; events: TraceEvent[] };

export async function runLiveLoop(options: {
  apiKey: string;
  effort: Effort;
  preset: Preset;
  customPrompt: string;
  samples: Record<string, string>;
  kernelLabel: string;
  kernelKind: "python" | "javascript";
  onEvent: (event: TraceEvent) => void;
  signal?: AbortSignal;
}): Promise<LiveRunResult> {
  const events: TraceEvent[] = [];
  const started = Date.now();
  const emit = (event: TraceEvent) => {
    events.push(event);
    options.onEvent(event);
  };

  emit({
    type: "banner",
    t: 0,
    label: HARNESS_LABEL,
    text: `Live run. Model output is ${LIVE_LABEL}. Tools run in the ${HARNESS_LABEL}.`,
  });

  const counters: LoopCounters = {
    steps: 0,
    depth: 0,
    subagents: 0,
    compactions: 0,
    startedAt: started,
  };

  const root = await runAgent({
    ...options,
    agentId: "root",
    name: "root",
    task: options.preset.id === "custom" ? options.customPrompt : options.preset.prompt,
    depth: 0,
    counters,
    emit,
    started,
  });

  await killKernel("root");

  if (!root.ok) return { ok: false, failure: root.failure, events };
  emit({
    type: "agent_status",
    t: Date.now() - started,
    label: HARNESS_LABEL,
    agentId: "root",
    name: "root",
    status: "done",
  });
  emit({
    type: "final",
    t: Date.now() - started,
    label: LIVE_LABEL,
    answer: root.answer,
  });
  return { ok: true, events };
}

async function runAgent(options: {
  apiKey: string;
  effort: Effort;
  preset: Preset;
  customPrompt: string;
  samples: Record<string, string>;
  kernelLabel: string;
  kernelKind: "python" | "javascript";
  agentId: string;
  name: string;
  task: string;
  depth: number;
  counters: LoopCounters;
  emit: (event: TraceEvent) => void;
  started: number;
  signal?: AbortSignal;
}): Promise<{ ok: true; answer: string } | { ok: false; failure: LiveFailure }> {
  const sys = systemPrompt();
  let messages: ChatMessage[] = [
    { role: "system", content: sys },
    {
      role: "user",
      content:
        options.agentId === "root"
          ? userPrompt(options.preset, options.customPrompt, options.samples)
          : `Subtask for ${options.name}: ${options.task}`,
    },
  ];
  let kernelStep = 0;
  options.counters.depth = Math.max(options.counters.depth, options.depth);

  while (true) {
    const hit = checkLoopLimits(options.counters);
    if (hit) {
      return fail(limitMessage(hit));
    }
    options.counters.steps += 1;
    options.emit({
      type: "meter",
      t: Date.now() - options.started,
      label: HARNESS_LABEL,
      used: estimateTokens(JSON.stringify(messages)),
      budget: DEMO_BUDGET_TOKENS,
    });

    const result = await callOpenRouter({
      apiKey: options.apiKey,
      messages,
      effort: options.effort,
      signal: options.signal,
    });
    if (!result.ok) return { ok: false, failure: result };

    const parsed = result.parsed;
    options.emit({
      type: "model",
      t: Date.now() - options.started,
      label: LIVE_LABEL,
      agentId: options.agentId,
      reasoning: parsed.reasoning ?? "",
      content: parsed.content,
      finishReason: parsed.finish_reason ?? "",
      usage: parsed.usage ?? undefined,
      usageLabel: USAGE_LIVE_LABEL,
    });

    if (parsed.tool_calls.length === 0) {
      return { ok: true, answer: parsed.content?.trim() || "(no text)" };
    }

    messages = [...messages, assistantTurnForLoop(parsed.assistantMessage)];

    for (const call of parsed.tool_calls) {
      const parsedArgs = parseToolArguments(call.function.name, call.function.arguments);
      if (!parsedArgs.ok) {
        messages.push(toolResultMessage(call.id, parsedArgs.error));
        continue;
      }
      switch (parsedArgs.name) {
        case "run_python": {
          kernelStep += 1;
          const exec = await execKernel(options.agentId, parsedArgs.args.code);
          options.emit({
            type: "kernel",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            agentId: options.agentId,
            step: kernelStep,
            code: parsedArgs.args.code,
            stdout: exec.stdout,
            stderr: exec.stderr,
            error: exec.error,
            durationMs: exec.durationMs,
            kernelKind: exec.kernelKind,
            kernelLabel: exec.kernelLabel,
          });
          options.emit({
            type: "variables",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            agentId: options.agentId,
            step: kernelStep,
            variables: exec.variables.map((variable) => ({ ...variable, label: HARNESS_LABEL })),
          });
          messages.push(
            toolResultMessage(
              call.id,
              JSON.stringify({
                stdout: exec.stdout,
                stderr: exec.stderr,
                error: exec.error,
                variables: exec.variables,
              }),
            ),
          );
          break;
        }
        case "spawn_subagent": {
          const spawnHit = canSpawn(options.counters);
          if (spawnHit) {
            messages.push(toolResultMessage(call.id, limitMessage(spawnHit)));
            break;
          }
          options.counters.subagents += 1;
          const childId = `${options.agentId}/${parsedArgs.args.name}`;
          options.emit({
            type: "spawn",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            parentId: options.agentId,
            childId,
            name: parsedArgs.args.name,
            task: parsedArgs.args.task,
          });
          options.emit({
            type: "agent_status",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            agentId: childId,
            name: parsedArgs.args.name,
            status: "running",
          });
          const child = await runAgent({
            ...options,
            agentId: childId,
            name: parsedArgs.args.name,
            task: parsedArgs.args.task,
            depth: options.depth + 1,
          });
          await killKernel(childId);
          if (!child.ok) return child;
          options.emit({
            type: "merge",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            childId,
            parentId: options.agentId,
            result: child.answer,
          });
          options.emit({
            type: "agent_status",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            agentId: childId,
            name: parsedArgs.args.name,
            status: "merged",
          });
          messages.push(toolResultMessage(call.id, child.answer));
          break;
        }
        case "compact_context": {
          const compactHit = canCompact(options.counters);
          if (compactHit) {
            messages.push(toolResultMessage(call.id, limitMessage(compactHit)));
            break;
          }
          options.counters.compactions += 1;
          const before = estimateTokens(JSON.stringify(messages));
          const next = compactedContext(sys, parsedArgs.args.summary);
          const after = estimateTokens(next);
          messages = [
            { role: "system", content: sys },
            { role: "user", content: `Handoff summary:\n${parsedArgs.args.summary}` },
          ];
          options.emit({
            type: "compaction",
            t: Date.now() - options.started,
            label: HARNESS_LABEL,
            agentId: options.agentId,
            before,
            after,
            budget: DEMO_BUDGET_TOKENS,
            summary: parsedArgs.args.summary,
          });
          break;
        }
        default: {
          const _exhaustive: never = parsedArgs;
          return _exhaustive;
        }
      }
    }
  }
}

function fail(message: string): { ok: false; failure: LiveFailure } {
  return {
    ok: false,
    failure: { ok: false, status: "network", message, offerReplay: true },
  };
}
