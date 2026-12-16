import { expect, test } from "bun:test";

import { INPUT_TEXT, MODEL_ID } from "../shared/labels.ts";
import { ROUTE_QUESTIONS, URGENCY_LEVELS } from "../shared/questions.ts";
import { buildDecisionRequest } from "../server/route.ts";

test("one request asks queue, needs_human, and urgency", () => {
  expect(ROUTE_QUESTIONS.queue.type).toBe("choice");
  expect(ROUTE_QUESTIONS.queue.criteria).toEqual({
    billing: "Invoices, payments, refunds, charges.",
    bug: "Something is broken or not working.",
    sales: "Pricing, demos, buying, upgrades.",
    spam: "Unsolicited marketing, scams, irrelevant promotions.",
  });
  expect(ROUTE_QUESTIONS.needs_human).toEqual({
    type: "noul",
    instructions: "Does this item need a human to reply today?",
  });
  expect(ROUTE_QUESTIONS.urgency.type).toBe("score");
  expect(ROUTE_QUESTIONS.urgency.criteria).toEqual([...URGENCY_LEVELS]);
  expect(ROUTE_QUESTIONS.urgency.criteria).toHaveLength(5);
});

test("the request sends the raw file inline with a text lead-in", () => {
  const request = buildDecisionRequest({
    block: "audio",
    data: "AAAA",
    mimeType: "audio/wav",
  });
  expect(request.model).toBe(MODEL_ID);
  expect(request.api_version).toBe("v1beta");
  expect(request.input[0]).toEqual({ type: "text", text: INPUT_TEXT });
  expect(request.input[1]).toEqual({ type: "audio", data: "AAAA", mime_type: "audio/wav" });
  expect(request.questions).toBe(ROUTE_QUESTIONS);

  const image = buildDecisionRequest({ block: "image", data: "BBBB", mimeType: "image/png" });
  expect(image.input[1]).toEqual({ type: "image", data: "BBBB", mime_type: "image/png" });
  const document = buildDecisionRequest({ block: "document", data: "CCCC", mimeType: "application/pdf" });
  expect(document.input[1]).toEqual({ type: "document", data: "CCCC", mime_type: "application/pdf" });
  const video = buildDecisionRequest({ block: "video", data: "DDDD", mimeType: "video/mp4" });
  expect(video.input[1]).toEqual({ type: "video", data: "DDDD", mime_type: "video/mp4" });
});
