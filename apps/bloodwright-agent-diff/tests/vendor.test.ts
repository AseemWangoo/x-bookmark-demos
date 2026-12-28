import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

describe("vendored bloodwright-core", () => {
  test("is the official 0.1.0-alpha.1 Apache-2.0 package via file:", () => {
    const pkg = JSON.parse(readFileSync(join(root, "vendor/bloodwright-core/package.json"), "utf8")) as {
      name: string;
      version: string;
      license: string;
      author: string;
    };
    expect(pkg.name).toBe("bloodwright-core");
    expect(pkg.version).toBe("0.1.0-alpha.1");
    expect(pkg.license).toBe("Apache-2.0");
    expect(pkg.author).toBe("Raihan Khan");
    const license = readFileSync(join(root, "vendor/bloodwright-core/LICENSE"), "utf8");
    expect(license).toContain("Apache License");
    expect(license).toContain("Version 2.0");
    expect(existsSync(join(root, "vendor/bloodwright-core/cli.js"))).toBe(true);
    expect(existsSync(join(root, "vendor/bloodwright-core/mcp.js"))).toBe(true);
    expect(existsSync(join(root, "vendor/bloodwright-core/session.js"))).toBe(true);

    const app = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(app.dependencies["bloodwright-core"]).toBe("file:./vendor/bloodwright-core");
    expect(app.dependencies.playwright).toBe("1.66.1");
    expect(app.dependencies["gpt-tokenizer"]).toBe("4.1.2");
    expect(app.dependencies.bloodwright).toBeUndefined();
    expect(JSON.stringify(app.dependencies)).not.toContain('"bloodwright-core":"0.1.0-alpha.1"');

    const bunfig = readFileSync(join(root, "bunfig.toml"), "utf8");
    expect(bunfig).toContain("minimumReleaseAge = 259200");

    const lock = readFileSync(join(root, "bun.lock"), "utf8");
    expect(lock.includes("bloodwright-core-0.1.0-alpha.1.tgz")).toBe(false);
    expect(lock.includes("file:./vendor/bloodwright-core") || lock.includes("file:vendor/bloodwright-core")).toBe(true);
    expect(lock.includes("registry.npmjs.org/bloodwright-core")).toBe(false);
  });
});
