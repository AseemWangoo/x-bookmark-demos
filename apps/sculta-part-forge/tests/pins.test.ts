import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";

test("bunfig keeps the three-day release gate", () => {
  const text = readFileSync(new URL("../bunfig.toml", import.meta.url), "utf8");
  expect(text).toContain("minimumReleaseAge = 259200");
});

test("registry pins stay on the versions that clear the gate", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  expect(pkg.dependencies["sculta-3d"]).toBe("0.4.6");
  expect(pkg.dependencies.three).toBe("0.187.0");
  expect(pkg.devDependencies["@types/three"]).toBe("0.187.0");
  expect(pkg.dependencies.ai).toBe("7.1.1");
  expect(pkg.dependencies["@ai-sdk/gateway"]).toBe("4.0.163");
  expect(pkg.dependencies["lucide-react"]).toBe("1.69.0");
  expect(pkg.dependencies.shadcn).toBe("4.23.0");
});
