import { stage } from "../server/stage.ts";

const arg = process.argv[2];
if (arg !== "buggy" && arg !== "fixed") {
  console.error("usage: bun run scripts/stage.ts buggy|fixed");
  process.exit(1);
}
stage(arg);
