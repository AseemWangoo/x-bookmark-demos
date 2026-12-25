import { expect, test } from "bun:test";

import { handleRequest, originAllowed } from "../server/http.ts";
import { KERNEL_BODY_LIMIT } from "../shared/limits.ts";

test("kernel HTTP rejects a foreign origin and oversized bodies", async () => {
  expect(originAllowed("http://127.0.0.1:5173")).toBe(true);
  expect(originAllowed("https://evil.example")).toBe(false);

  const denied = await handleRequest(
    new Request("http://127.0.0.1:8787/api/kernel/exec", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "t", code: "print(1)" }),
    }),
  );
  expect(denied.status).toBe(403);

  const huge = "x".repeat(KERNEL_BODY_LIMIT + 10);
  const tooBig = await handleRequest(
    new Request("http://127.0.0.1:8787/api/kernel/exec", {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:5173",
        "Content-Type": "application/json",
        "Content-Length": String(huge.length),
      },
      body: JSON.stringify({ sessionId: "t", code: huge }),
    }),
  );
  expect(tooBig.status).toBe(413);
});
