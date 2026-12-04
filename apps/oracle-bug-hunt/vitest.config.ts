import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["oracles/**/*.oracle.ts"],
    exclude: ["vendor/**", "dist/**", "node_modules/**"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
