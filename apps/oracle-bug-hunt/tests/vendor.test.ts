import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

describe("vendored @tanstack/oracles", () => {
  test("is the official 0.0.1 MIT package, not a registry range", () => {
    const pkg = JSON.parse(readFileSync(join(root, "vendor/tanstack-oracles/package.json"), "utf8")) as {
      name: string;
      version: string;
      license: string;
    };
    expect(pkg.name).toBe("@tanstack/oracles");
    expect(pkg.version).toBe("0.0.1");
    expect(pkg.license).toBe("MIT");
    const license = readFileSync(join(root, "vendor/tanstack-oracles/LICENSE"), "utf8");
    expect(license.startsWith("MIT License")).toBe(true);
    expect(license).toContain("Copyright (c) 2026-present Tanner Linsley");
    const app = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(app.dependencies["@tanstack/oracles"]).toBe("file:./vendor/tanstack-oracles");
    expect(app.dependencies.vitest).toBe("5.1.2");
    expect(app.dependencies["fast-check"]).toBe("4.11.0");
    expect(JSON.stringify(app.dependencies)).not.toContain('"@tanstack/oracles":"0.0.1"');
    const bunfig = readFileSync(join(root, "bunfig.toml"), "utf8");
    expect(bunfig).toContain("minimumReleaseAge = 259200");
    const lock = readFileSync(join(root, "bun.lock"), "utf8");
    expect(lock.includes("oracles-0.0.1.tgz")).toBe(false);
    expect(lock.includes("file:./vendor/tanstack-oracles")).toBe(true);
    expect(existsSync(join(root, "vendor/tanstack-oracles/dist/esm/index.js"))).toBe(true);
    expect(existsSync(join(root, "vendor/tanstack-oracles/dist/esm/index.d.ts"))).toBe(true);
  });

  test("oracleProperty resolves the pinned vitest", () => {
    const requireFromLibrary = createRequire(
      join(root, "node_modules/@tanstack/oracles/dist/esm/oracle-property.js"),
    );
    const resolved = requireFromLibrary.resolve("vitest/package.json");
    const pkg = JSON.parse(readFileSync(resolved, "utf8")) as { version: string };
    expect(pkg.version).toBe("5.1.2");
    expect(resolved.includes(`${join("node_modules", "@tanstack", "oracles", "node_modules")}`)).toBe(false);
  });
});
