import { HARNESS_LABEL } from "./labels.ts";
import { LOOP_LIMITS } from "./limits.ts";
import type { Preset } from "./presets.ts";

export function systemPrompt(): string {
  return [
    "You are INTELLECT-4 running inside a small demo harness.",
    `This harness is labeled ${HARNESS_LABEL}. It is not Prime Agent.`,
    "Work in a loop: keep notes in Python variables, call tools, and finish with a short answer.",
    "Tools you may call:",
    "- run_python({ code }): run Python in a persistent local kernel. Sample files are in the working directory.",
    "- spawn_subagent({ task, name }): start a child agent with its own kernel.",
    "- compact_context({ summary }): write a handoff summary when the demo context is large.",
    `Limits: ${LOOP_LIMITS.maxSteps} steps, sub-agent depth ${LOOP_LIMITS.maxDepth}, ${LOOP_LIMITS.maxSubagents} sub-agents, ${LOOP_LIMITS.maxCompactions} compactions.`,
    "Do not claim to be Prime Agent. Do not invent files that are not listed.",
  ].join("\n");
}

export function userPrompt(preset: Preset, custom: string, samples: Record<string, string>): string {
  const task = preset.id === "custom" ? custom.trim() : preset.prompt;
  const files = preset.sampleFiles.length > 0 ? preset.sampleFiles : Object.keys(samples);
  const blocks = files
    .filter((name) => samples[name])
    .map((name) => `--- ${name} ---\n${samples[name]}`);
  return [`Task: ${task}`, "Bundled sample files:", ...blocks].join("\n\n");
}
