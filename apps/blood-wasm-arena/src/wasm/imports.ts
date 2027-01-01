/** Parse a wasm module's import count without instantiating it. */
export function wasmImportCount(bytes: Uint8Array): number {
  if (bytes.length < 8) throw new Error("too small to be wasm");
  if (bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
    throw new Error("missing wasm magic");
  }
  let i = 8;
  while (i < bytes.length) {
    const id = bytes[i++]!;
    const size = readLeb(bytes, i);
    i = size.next;
    const end = i + size.value;
    if (id === 2) {
      const count = readLeb(bytes, i);
      return count.value;
    }
    i = end;
  }
  return 0;
}

function readLeb(bytes: Uint8Array, start: number): { value: number; next: number } {
  let value = 0;
  let shift = 0;
  let i = start;
  while (i < bytes.length) {
    const b = bytes[i++]!;
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value, next: i };
    shift += 7;
  }
  throw new Error("truncated leb128");
}
