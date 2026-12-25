import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { JsKernel } from "../shared/js-kernel.ts";
import { SIMULATED_KERNEL_LABEL } from "../shared/labels.ts";
import { processAlive } from "../server/proc.ts";
import { PythonKernel, pythonAvailable } from "../server/python-kernel.ts";

const samples = join(import.meta.dir, "..", "samples");

describe("kernel variable snapshot", () => {
  test("javascript kernel keeps variables across steps", () => {
    const kernel = new JsKernel();
    const first = kernel.exec("alpha = 41");
    expect(first.kernelKind).toBe("javascript");
    expect(first.variables.some((row) => row.name === "alpha" && row.repr === "41")).toBe(true);
    const second = kernel.exec("beta = alpha + 1\nprint(beta)");
    expect(second.stdout).toContain("42");
    const names = second.variables.map((row) => row.name).sort();
    expect(names).toEqual(["alpha", "beta"]);
    expect(SIMULATED_KERNEL_LABEL).toContain("simulated kernel");
  });

  test("python kernel snapshots names, types, and short reprs", async () => {
    if (!(await pythonAvailable())) {
      const kernel = new JsKernel();
      const result = kernel.exec("alpha = 41\nbeta = alpha + 1");
      expect(result.variables.length).toBeGreaterThan(0);
      return;
    }
    const kernel = await PythonKernel.start(samples);
    try {
      const first = await kernel.exec("alpha = 41\nnotes = ['east', 'west']");
      expect(first.error).toBeNull();
      expect(first.variables.some((row) => row.name === "alpha" && row.type === "int" && row.repr === "41")).toBe(true);
      const second = await kernel.exec("beta = alpha + 1\nprint(beta)");
      expect(second.stdout).toContain("42");
      expect(second.variables.some((row) => row.name === "beta" && row.repr === "42")).toBe(true);
      expect(second.variables.some((row) => row.name === "notes" && row.type === "list")).toBe(true);
    } finally {
      kernel.kill();
    }
  });
});

describe("kernel timeout kills the process group", () => {
  test("a hung python snippet is killed with its children", async () => {
    if (!(await pythonAvailable())) {
      const kernel = new JsKernel();
      const result = kernel.exec("alpha = 1");
      expect(result.timedOut).toBe(false);
      return;
    }
    const kernel = await PythonKernel.start(samples);
    const pid = kernel.pid;
    const result = await kernel.exec(
      "import subprocess, time\nchild = subprocess.Popen(['sleep', '30'])\ntime.sleep(30)\n",
      400,
    );
    expect(result.timedOut).toBe(true);
    await Bun.sleep(80);
    expect(processAlive(pid)).toBe(false);
    expect(kernel.alive()).toBe(false);
  });
});
