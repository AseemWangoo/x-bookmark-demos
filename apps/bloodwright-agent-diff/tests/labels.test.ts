import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  CLAIM_README_ADAPTER,
  CLAIM_SPEED_RAM,
  CLAIM_TOKENS,
  CLAIMS_BOX_TITLE,
  CREDIT_LINE,
  MEASURED_LABEL,
  THIMORROW_NOTE,
  UNOFFICIAL_LINE,
} from "../shared/labels.ts";

const root = join(import.meta.dir, "..");

test("honesty labels are present in shared labels, UI, and README", () => {
  expect(MEASURED_LABEL).toBe("measured on this machine");
  expect(CLAIMS_BOX_TITLE).toBe("Publisher claims (not measured here)");
  expect(CLAIM_SPEED_RAM).toContain("9.2x faster / 87% less RAM");
  expect(CLAIM_README_ADAPTER).toContain("19–50% slower");
  expect(CLAIM_TOKENS).toContain("55% fewer tokens");
  expect(THIMORROW_NOTE).toContain("Thimorrow");
  expect(CREDIT_LINE).toBe("Bloodwright by Raihan Khan, Apache-2.0.");
  expect(UNOFFICIAL_LINE).toContain("not affiliated");

  const ui = readFileSync(join(root, "src/App.tsx"), "utf8");
  expect(ui).toContain("MEASURED_LABEL");
  expect(ui).toContain("CLAIMS_BOX_TITLE");
  expect(ui).toContain("PUBLISHER_CLAIMS");
  expect(ui).toContain("THIMORROW_NOTE");
  expect(ui).toContain("CREDIT_LINE");
  expect(ui).toContain("UNOFFICIAL_LINE");

  const readme = readFileSync(join(root, "README.md"), "utf8");
  for (const label of [
    MEASURED_LABEL,
    CLAIMS_BOX_TITLE,
    CLAIM_SPEED_RAM,
    CLAIM_README_ADAPTER,
    CLAIM_TOKENS,
    THIMORROW_NOTE,
    CREDIT_LINE,
    UNOFFICIAL_LINE,
  ]) {
    expect(readme).toContain(label);
  }
});
