import { copyFileSync } from "node:fs";
import { join } from "node:path";

import type { Implementation } from "../shared/types.ts";
import { appRoot } from "./root.ts";

export const ownedPath = join(appRoot, "cart", "owned.ts");

export function stage(implementation: Implementation): void {
  copyFileSync(join(appRoot, "cart", `${implementation}.ts`), ownedPath);
}
