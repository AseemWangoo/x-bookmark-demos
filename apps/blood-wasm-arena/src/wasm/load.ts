export type HtmlxExports = {
  memory: WebAssembly.Memory;
  blood_alloc: (len: number, align: number) => number;
  blood_free: (ptr: number, len: number) => void;
  extract: (inp: number, len: number, out: number, cap: number) => number;
  __wasm_call_ctors?: () => void;
};

export class WasmTrapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WasmTrapError";
  }
}

export type HtmlxRunner = {
  extractBytes: (input: Uint8Array) => Uint8Array;
  extractHtml: (html: string) => string;
  discard: () => void;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: false });

function asExports(instance: WebAssembly.Instance): HtmlxExports {
  const e = instance.exports;
  if (!(e.memory instanceof WebAssembly.Memory)) {
    throw new Error("htmlx.wasm is missing memory");
  }
  if (typeof e.blood_alloc !== "function" || typeof e.blood_free !== "function" || typeof e.extract !== "function") {
    throw new Error("htmlx.wasm is missing blood_alloc/blood_free/extract");
  }
  return e as unknown as HtmlxExports;
}

function u32(n: number): number {
  return n >>> 0;
}

export async function instantiateHtmlx(module: WebAssembly.Module): Promise<HtmlxRunner> {
  let instance: WebAssembly.Instance | null = await WebAssembly.instantiate(module, {});
  let exports = asExports(instance);
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  const discard = () => {
    instance = null;
  };

  const extractBytes = (input: Uint8Array): Uint8Array => {
    if (!instance) throw new WasmTrapError("Blood wasm instance was discarded after a trap");
    const { blood_alloc, blood_free, extract, memory } = exports;
    const len = input.length;
    let inp = 0;
    let out = 0;
    let cap = Math.max(64, len * 2 + 32);
    try {
      inp = u32(blood_alloc(len, 16));
      new Uint8Array(memory.buffer, inp, len).set(input);
      out = u32(blood_alloc(cap, 16));
      let r = u32(extract(inp, len, out, cap));
      if (r & 0x80000000) {
        const needed = r & 0x7fffffff;
        blood_free(out, cap);
        cap = needed;
        out = u32(blood_alloc(cap, 16));
        new Uint8Array(memory.buffer, inp, len).set(input);
        r = u32(extract(inp, len, out, cap));
        if (r & 0x80000000) {
          throw new Error(`extract still needed ${r & 0x7fffffff} bytes after retry`);
        }
      }
      const view = new Uint8Array(memory.buffer, out, r);
      const copy = view.slice();
      blood_free(out, cap);
      blood_free(inp, len);
      return copy;
    } catch (err) {
      discard();
      if (err instanceof WasmTrapError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new WasmTrapError(`Blood wasm trapped: ${message}`);
    }
  };

  return {
    extractBytes,
    extractHtml(html: string): string {
      return decoder.decode(extractBytes(encoder.encode(html)));
    },
    discard,
  };
}

export async function loadHtmlx(wasmBytes: BufferSource): Promise<{ module: WebAssembly.Module; runner: HtmlxRunner }> {
  const module = await WebAssembly.compile(wasmBytes);
  const runner = await instantiateHtmlx(module);
  return { module, runner };
}

export async function fetchAndLoadHtmlx(url = "/htmlx.wasm"): Promise<{
  module: WebAssembly.Module;
  runner: HtmlxRunner;
  bytes: Uint8Array;
}> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`failed to fetch ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const loaded = await loadHtmlx(bytes);
  return { ...loaded, bytes };
}
