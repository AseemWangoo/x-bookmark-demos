import { expect, test } from "bun:test";

import {
  CLAIMS_TITLE,
  CREDIT_LINE,
  MEASURED_LABEL,
  TOKENIZER_NOTE,
  UNOFFICIAL_LINE,
} from "../src/lib/labels.ts";

test("honesty labels stay explicit", () => {
  expect(MEASURED_LABEL).toBe("Measured in this browser");
  expect(TOKENIZER_NOTE).toContain("not an HTML5 parser");
  expect(CLAIMS_TITLE).toBe("Publisher claims (not measured here)");
  expect(CREDIT_LINE).toBe("Blood by Anomaly, MIT.");
  expect(UNOFFICIAL_LINE).toContain("not affiliated with Anomaly");
});
