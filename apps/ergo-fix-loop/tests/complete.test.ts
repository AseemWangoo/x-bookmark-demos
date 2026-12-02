import { describe, expect, test } from "bun:test";

import { MIN_MAX_TOKENS } from "../shared/types.ts";
import { buildRequestBody, completeWithClient, type ChatCompletionsLike } from "../server/complete.ts";
import { readEffort } from "../server/env.ts";

describe("live request body", () => {
  test("OpenRouter sends amazon/ergo-1.0, reasoning.effort medium, and max_tokens >= 8192", async () => {
    const bodies: Record<string, unknown>[] = [];
    let tick = 0;
    const chat: ChatCompletionsLike = {
      create: async (body) => {
        bodies.push(body);
        return (async function* () {
          yield { choices: [{ delta: { content: "```diff\n--- a/solution.ts\n+++ b/solution.ts\n```" } }] };
          yield {
            provider: "amazon-bedrock/global",
            usage: {
              prompt_tokens: 100,
              completion_tokens: 50,
              completion_tokens_details: { reasoning_tokens: 20 },
            },
          };
        })();
      },
    };
    const result = await completeWithClient(
      chat,
      {
        target: "openrouter",
        effort: "medium",
        maxTokens: 100,
        messages: [{ role: "user", content: "fix" }],
      },
      () => {
        tick += 2_000;
        return tick;
      },
    );
    const body = bodies[0];
    expect(body?.model).toBe("amazon/ergo-1.0");
    expect(body?.max_tokens).toBe(MIN_MAX_TOKENS);
    expect(body?.stream).toBe(true);
    expect(body?.reasoning).toEqual({ effort: "medium" });
    expect(body?.reasoning_effort).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("none");
    expect(JSON.stringify(body)).not.toContain("xhigh");
    expect(result.outputTokens).toBe(50);
    expect(result.reasoningTokens).toBe(20);
    expect(result.generationMs).toBe(2_000);
    expect(result.provider).toBe("amazon-bedrock/global");
  });

  test("Bedrock sends global.amazon.ergo-1.0 and reasoning_effort medium", () => {
    const body = buildRequestBody({
      target: "bedrock",
      effort: "medium",
      maxTokens: MIN_MAX_TOKENS,
      messages: [{ role: "system", content: "fix" }],
    });
    expect(body.model).toBe("global.amazon.ergo-1.0");
    expect(body.reasoning_effort).toBe("medium");
    expect(body.reasoning).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("none");
  });

  test("effort env never resolves to none, xhigh, or max", () => {
    expect(readEffort({})).toBe("medium");
    expect(readEffort({ REASONING_EFFORT: "none" })).toBe("medium");
    expect(readEffort({ REASONING_EFFORT: "xhigh" })).toBe("medium");
    expect(readEffort({ REASONING_EFFORT: "max" })).toBe("medium");
    expect(readEffort({ REASONING_EFFORT: "minimal" })).toBe("medium");
    expect(readEffort({ REASONING_EFFORT: "high" })).toBe("high");
    expect(readEffort({ REASONING_EFFORT: "low" })).toBe("low");
  });
});
