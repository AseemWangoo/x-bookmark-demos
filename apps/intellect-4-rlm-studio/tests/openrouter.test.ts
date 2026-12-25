import { describe, expect, test } from "bun:test";

import { LIVE_LABEL, MODEL_ID, OPENROUTER_URL } from "../shared/labels.ts";
import {
  assistantTurnForLoop,
  buildChatBody,
  callOpenRouter,
  mapLiveError,
  parseCompletion,
  toolResultMessage,
} from "../shared/openrouter.ts";
import { HARNESS_TOOLS } from "../shared/tools.ts";

const SECRET = "sk-or-v1-test-secret-do-not-store";

describe("OpenRouter request body and response parsing", () => {
  test("builds the chat completions body with model, tools, and reasoning.effort", () => {
    const body = buildChatBody({
      messages: [{ role: "user", content: "hi" }],
      effort: "max",
    });
    expect(body.model).toBe(MODEL_ID);
    expect(body.reasoning).toEqual({ effort: "max" });
    expect(body.tools).toEqual(HARNESS_TOOLS);
    expect(JSON.stringify(body)).not.toContain(SECRET);
  });

  test("parses content, reasoning, reasoning_details, tool_calls, finish_reason, and usage", () => {
    const details = [{ type: "reasoning.text", text: "keep me" }];
    const parsed = parseCompletion({
      choices: [
        {
          finish_reason: "tool_calls",
          message: {
            content: null,
            reasoning: "I should run python",
            reasoning_details: details,
            tool_calls: [
              {
                id: "call_1",
                type: "function",
                function: { name: "run_python", arguments: "{\"code\":\"print(1)\"}" },
              },
            ],
          },
        },
      ],
      usage: {
        prompt_tokens: 11,
        completion_tokens: 7,
        total_tokens: 18,
        completion_tokens_details: { reasoning_tokens: 4 },
      },
    });
    expect(parsed.content).toBeNull();
    expect(parsed.reasoning).toBe("I should run python");
    expect(parsed.reasoning_details).toBe(details);
    expect(parsed.tool_calls[0]?.function.name).toBe("run_python");
    expect(parsed.finish_reason).toBe("tool_calls");
    expect(parsed.usage?.prompt_tokens).toBe(11);
    expect(parsed.label).toBe(LIVE_LABEL);
    const replayed = assistantTurnForLoop(parsed.assistantMessage);
    expect(replayed.reasoning_details).toBe(details);
    expect(toolResultMessage("call_1", "ok")).toEqual({
      role: "tool",
      tool_call_id: "call_1",
      content: "ok",
    });
  });

  test("stubbed fetch sends the expected body and never puts the key in the URL", async () => {
    const seen: { url?: string; body?: string; authorization?: string | null } = {};
    const result = await callOpenRouter({
      apiKey: SECRET,
      effort: "high",
      messages: [{ role: "user", content: "audit" }],
      fetchImpl: async (url, init) => {
        seen.url = url;
        seen.body = typeof init?.body === "string" ? init.body : "";
        seen.authorization = new Headers(init?.headers).get("Authorization");
        return new Response(
          JSON.stringify({
            choices: [{ finish_reason: "stop", message: { content: "done", reasoning: "ok" } }],
            usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
          }),
          { status: 200 },
        );
      },
    });
    expect(seen.url).toBe(OPENROUTER_URL);
    expect(seen.url).not.toContain(SECRET);
    expect(seen.body).toContain(MODEL_ID);
    expect(seen.body).toContain('"effort":"high"');
    expect(seen.authorization).toBe(`Bearer ${SECRET}`);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.parsed.content).toBe("done");
  });
});

describe("error mapping", () => {
  test("401/402/403/404/429 and network errors offer replay and do not look like fixtures", async () => {
    for (const status of [401, 402, 403, 404, 429]) {
      const result = await callOpenRouter({
        apiKey: SECRET,
        effort: "low",
        messages: [{ role: "user", content: "x" }],
        fetchImpl: async () =>
          new Response(JSON.stringify({ error: { message: `nope ${SECRET}`, code: status } }), { status }),
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.status).toBe(status);
        expect(result.offerReplay).toBe(true);
        expect(result.message).not.toContain(SECRET);
        expect(result.message).not.toContain("replay fixture");
        expect(result.message.toLowerCase()).toContain("replay");
      }
      expect(mapLiveError(status, "x")).toContain(String(status));
    }

    const network = await callOpenRouter({
      apiKey: SECRET,
      effort: "low",
      messages: [{ role: "user", content: "x" }],
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(network.ok).toBe(false);
    if (!network.ok) {
      expect(network.status).toBe("network");
      expect(network.offerReplay).toBe(true);
      expect(network.message).not.toContain("replay fixture (hand-authored)");
    }
  });
});
