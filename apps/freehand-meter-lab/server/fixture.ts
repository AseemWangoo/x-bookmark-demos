import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const taskDir = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "task");

export type TaskFiles = {
  source: string;
  tests: string;
  fixed: string;
};

export function loadTask(): TaskFiles {
  return {
    source: readFileSync(join(taskDir, "fare.ts"), "utf8"),
    tests: readFileSync(join(taskDir, "fare.test.ts"), "utf8"),
    fixed: readFileSync(join(taskDir, "fare.fixed.ts"), "utf8"),
  };
}

export const TASK_TITLE = "Make the failing tests pass";
