import { KERNEL_OUTPUT_CAP } from "./limits.ts";
import type { VariableSnap } from "./trace.ts";

export type KernelExecResult = {
  stdout: string;
  stderr: string;
  error: string | null;
  durationMs: number;
  variables: Array<Omit<VariableSnap, "label">>;
  timedOut: boolean;
  kernelKind: "python" | "javascript";
};

type JsValue = string | number | boolean | null | JsValue[] | { [key: string]: JsValue };

export class JsKernel {
  private vars = new Map<string, JsValue>();

  snapshot(): Array<Omit<VariableSnap, "label">> {
    return [...this.vars.entries()].map(([name, value]) => ({
      name,
      type: jsType(value),
      repr: shortRepr(value),
    }));
  }

  reset(): void {
    this.vars.clear();
  }

  exec(code: string): KernelExecResult {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let error: string | null = null;
    try {
      for (const rawLine of code.split("\n")) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const printed = /^print\((.*)\)$/.exec(line);
        if (printed) {
          stdout += `${stringify(this.evalExpr(printed[1] ?? ""))}\n`;
          continue;
        }
        const assigned = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line);
        if (assigned) {
          this.vars.set(assigned[1]!, this.evalExpr(assigned[2]!));
          continue;
        }
        this.evalExpr(line);
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
      stderr = error;
    }
    return {
      stdout: stdout.slice(0, KERNEL_OUTPUT_CAP),
      stderr: stderr.slice(0, KERNEL_OUTPUT_CAP),
      error,
      durationMs: Math.max(0, Date.now() - started),
      variables: this.snapshot(),
      timedOut: false,
      kernelKind: "javascript",
    };
  }

  private evalExpr(source: string): JsValue {
    const text = source.trim();
    if (text === "True" || text === "true") return true;
    if (text === "False" || text === "false") return false;
    if (text === "None" || text === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
    if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
      return text.slice(1, -1);
    }
    if (text.startsWith("[") && text.endsWith("]")) {
      const inner = text.slice(1, -1).trim();
      if (!inner) return [];
      return inner.split(",").map((part) => this.evalExpr(part));
    }
    if (this.vars.has(text)) return this.vars.get(text)!;
    const bin = /^(.+?)\s*([+\-*/])\s*(.+)$/.exec(text);
    if (bin) {
      const left = this.evalExpr(bin[1]!);
      const right = this.evalExpr(bin[3]!);
      if (typeof left !== "number" || typeof right !== "number") {
        throw new Error("simulated kernel only adds numbers");
      }
      switch (bin[2]) {
        case "+":
          return left + right;
        case "-":
          return left - right;
        case "*":
          return left * right;
        case "/":
          return left / right;
        default:
          throw new Error("unsupported operator");
      }
    }
    const len = /^len\((.+)\)$/.exec(text);
    if (len) {
      const value = this.evalExpr(len[1]!);
      if (typeof value === "string" || Array.isArray(value)) return value.length;
      throw new Error("len() needs a string or list");
    }
    throw new Error(`simulated kernel cannot evaluate: ${text}`);
  }
}

function jsType(value: JsValue): string {
  if (value === null) return "NoneType";
  if (Array.isArray(value)) return "list";
  switch (typeof value) {
    case "string":
      return "str";
    case "number":
      return Number.isInteger(value) ? "int" : "float";
    case "boolean":
      return "bool";
    case "object":
      return "dict";
    default: {
      const _exhaustive: never = value;
      return _exhaustive;
    }
  }
}

function shortRepr(value: JsValue): string {
  const text = stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

function stringify(value: JsValue): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}
