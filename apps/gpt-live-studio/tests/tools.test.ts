import { expect, test } from "bun:test";

import {
  extractFunctionCalls,
  functionCallOutputEvent,
  responseCreateEvent,
  runLocalTool,
} from "../shared/tools.ts";
import { applyLiveEvent, emptyLiveState } from "../src/live/events.ts";

const nestedCall = {
  type: "response.event",
  delegation_id: "item_1",
  event: {
    type: "response.output_item.done",
    item: {
      type: "function_call",
      call_id: "call_owner_1",
      name: "lookup_service_owner",
      arguments: "{\"service\":\"api-gateway\"}",
    },
  },
};

test("function calls are read from nested response.output_item.done", () => {
  expect(extractFunctionCalls({ type: "response.event", event: { type: "response.function_call_arguments.done" } })).toEqual([]);
  const calls = extractFunctionCalls(nestedCall);
  expect(calls).toEqual([
    {
      call_id: "call_owner_1",
      name: "lookup_service_owner",
      arguments: "{\"service\":\"api-gateway\"}",
    },
  ]);
  const result = runLocalTool(calls[0]!);
  expect(result.summary).toContain("platform team");
  expect(result.pinId).toBe("api-gateway");
  const output = functionCallOutputEvent(calls[0]!.call_id, result.output, "tool_1");
  expect(output.type).toBe("response.item.create");
  expect(output.item.type).toBe("function_call_output");
  expect(output.item.call_id).toBe("call_owner_1");
  expect(responseCreateEvent("continue_1")).toEqual({ type: "response.create", event_id: "continue_1" });
});

test("live handler replies with function_call_output then response.create", () => {
  const next = applyLiveEvent(emptyLiveState(), nestedCall);
  expect(next.callouts[0]?.summary).toContain("lookup_service_owner(api-gateway)");
  expect(next.pendingReplies).toHaveLength(2);
  expect(next.pendingReplies[0]).toMatchObject({
    type: "response.item.create",
    item: { type: "function_call_output", call_id: "call_owner_1" },
  });
  expect(next.pendingReplies[1]).toMatchObject({ type: "response.create" });
});
