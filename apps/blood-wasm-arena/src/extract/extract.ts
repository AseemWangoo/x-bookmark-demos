/** Plain JavaScript port of blood/htmlx/lib.blood. Byte-oriented, same output. */

const AMP = 38;
const LT = 60;
const GT = 62;
const QUOT = 34;
const APOS = 39;
const SPACE = 32;
const HASH = 35;
const SEMI = 59;
const SLASH = 47;
const EQ = 61;
const DQ = 34;
const SQ = 39;
const BANG = 33;
const QMARK = 63;
const DASH = 45;
const CR = 13;
const LF = 10;
const TAB = 9;
const FF = 12;
const REPLACEMENT = 65533;

class Bytes {
  buf: Uint8Array;
  len: number;

  constructor(cap = 64) {
    this.buf = new Uint8Array(cap);
    this.len = 0;
  }

  pushByte(c: number): void {
    if (this.len >= this.buf.length) {
      const next = new Uint8Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    this.buf[this.len++] = c;
  }

  pushBytes(src: Uint8Array): void {
    for (let i = 0; i < src.length; i++) this.pushByte(src[i]!);
  }

  pushStr(s: string): void {
    for (let i = 0; i < s.length; i++) this.pushByte(s.charCodeAt(i));
  }

  pushU64(n: number): void {
    this.pushStr(String(n));
  }

  clear(): void {
    this.len = 0;
  }

  view(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }

  toBytes(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

function lower(c: number): number {
  return c >= 65 && c <= 90 ? c + 32 : c;
}

function isSpace(c: number): boolean {
  return c === SPACE || c === TAB || c === LF || c === CR || c === FF;
}

function isNameChar(c: number): boolean {
  return (
    (c >= 97 && c <= 122) ||
    (c >= 65 && c <= 90) ||
    (c >= 48 && c <= 57) ||
    c === DASH ||
    c === 58 ||
    c === 95
  );
}

function isWordByte(c: number): boolean {
  return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c >= 128;
}

function hexVal(c: number): number {
  if (c >= 48 && c <= 57) return c - 48;
  if (c >= 97 && c <= 102) return c - 97 + 10;
  if (c >= 65 && c <= 70) return c - 65 + 10;
  return -1;
}

function namedEntity(d: Uint8Array, a: number, b: number): number {
  const n = b - a;
  if (n === 3 && d[a] === 97 && d[a + 1] === 109 && d[a + 2] === 112) return AMP;
  if (n === 2 && d[a] === 108 && d[a + 1] === 116) return LT;
  if (n === 2 && d[a] === 103 && d[a + 1] === 116) return GT;
  if (n === 4 && d[a] === 113 && d[a + 1] === 117 && d[a + 2] === 111 && d[a + 3] === 116) return QUOT;
  if (n === 4 && d[a] === 97 && d[a + 1] === 112 && d[a + 2] === 111 && d[a + 3] === 115) return APOS;
  if (n === 4 && d[a] === 110 && d[a + 1] === 98 && d[a + 2] === 115 && d[a + 3] === 112) return SPACE;
  return -1;
}

function pushCp(o: Bytes, cp: number): void {
  if (cp < 128) {
    o.pushByte(cp);
  } else if (cp < 2048) {
    o.pushByte(192 + Math.floor(cp / 64));
    o.pushByte(128 + (cp % 64));
  } else if (cp < 65536) {
    o.pushByte(224 + Math.floor(cp / 4096));
    o.pushByte(128 + (Math.floor(cp / 64) % 64));
    o.pushByte(128 + (cp % 64));
  } else {
    o.pushByte(240 + Math.floor(cp / 262144));
    o.pushByte(128 + (Math.floor(cp / 4096) % 64));
    o.pushByte(128 + (Math.floor(cp / 64) % 64));
    o.pushByte(128 + (cp % 64));
  }
}

function decodeInto(d: Uint8Array, a: number, b: number, o: Bytes): void {
  let i = a;
  while (i < b) {
    if (d[i] === AMP) {
      const limit = i + 12 < b ? i + 12 : b;
      let semi = b;
      for (let j = i + 1; j < limit; j++) {
        if (d[j] === SEMI) {
          semi = j;
          break;
        }
      }
      if (semi >= b || semi === i + 1) {
        o.pushByte(AMP);
        i += 1;
        continue;
      }
      if (d[i + 1] === HASH) {
        const hex = i + 2 < semi && (d[i + 2] === 120 || d[i + 2] === 88);
        const start = hex ? i + 3 : i + 2;
        if (start >= semi) {
          o.pushByte(AMP);
          i += 1;
          continue;
        }
        let acc = 0;
        let ok = true;
        for (let j = start; j < semi; j++) {
          const dv = hex ? hexVal(d[j]!) : d[j]! >= 48 && d[j]! <= 57 ? d[j]! - 48 : -1;
          if (dv < 0 || acc > 1114111) {
            ok = false;
            break;
          }
          acc = acc * (hex ? 16 : 10) + dv;
        }
        const v = ok ? acc : -1;
        if (v < 0 || v > 1114111 || (v >= 55296 && v <= 57343)) {
          o.pushByte(AMP);
          i += 1;
        } else {
          pushCp(o, v === 0 ? REPLACEMENT : v);
          i = semi + 1;
        }
        continue;
      }
      const named = namedEntity(d, i + 1, semi);
      if (named < 0) {
        o.pushByte(AMP);
        i += 1;
      } else {
        o.pushByte(named);
        i = semi + 1;
      }
    } else {
      o.pushByte(d[i]!);
      i += 1;
    }
  }
}

function matchesAt(d: Uint8Array, i: number, lit: string): boolean {
  if (i + lit.length > d.length) return false;
  for (let k = 0; k < lit.length; k++) {
    if (d[i + k] !== lit.charCodeAt(k)) return false;
  }
  return true;
}

function imatchesAt(d: Uint8Array, i: number, lit: string): boolean {
  if (i + lit.length > d.length) return false;
  for (let k = 0; k < lit.length; k++) {
    if (lower(d[i + k]!) !== lit.charCodeAt(k)) return false;
  }
  return true;
}

function findFrom(d: Uint8Array, start: number, ch: number): number {
  for (let i = start; i < d.length; i++) {
    if (d[i] === ch) return i;
  }
  return d.length;
}

function findClose(d: Uint8Array, start: number, name: string): number {
  const n = d.length;
  for (let i = start; i < n; i++) {
    if (i + 2 + name.length > n) return n;
    if (
      d[i] === LT &&
      d[i + 1] === SLASH &&
      imatchesAt(d, i + 2, name) &&
      (i + 2 + name.length >= n || !isNameChar(d[i + 2 + name.length]!))
    ) {
      return i;
    }
  }
  return n;
}

function flushWords(t: Uint8Array, words: Uint8Array[]): void {
  const n = t.length;
  let i = 0;
  while (i < n) {
    if (!isWordByte(t[i]!)) {
      i += 1;
      continue;
    }
    let e = i;
    while (e < n && isWordByte(t[e]!)) e += 1;
    const w = new Bytes(e - i);
    for (let j = i; j < e; j++) w.pushByte(lower(t[j]!));
    words.push(w.toBytes());
    i = e;
  }
}

function buildOutput(words: Uint8Array[], links: Uint8Array[]): Uint8Array {
  const o = new Bytes(64 + words.length * 8 + links.length * 16);
  o.pushStr("W ");
  o.pushU64(words.length);
  o.pushByte(LF);
  for (const w of words) {
    o.pushBytes(w);
    o.pushByte(LF);
  }
  o.pushStr("L ");
  o.pushU64(links.length);
  o.pushByte(LF);
  for (const link of links) {
    o.pushBytes(link);
    o.pushByte(LF);
  }
  return o.toBytes();
}

export function extractHtmlBytes(d: Uint8Array): Uint8Array {
  const words: Uint8Array[] = [];
  const links: Uint8Array[] = [];
  const n = d.length;
  const text = new Bytes();
  let i = 0;
  while (i < n) {
    if (d[i] === LT) {
      if (matchesAt(d, i, "<!--")) {
        let e = n;
        for (let j = i + 4; j + 3 <= n; j++) {
          if (matchesAt(d, j, "-->")) {
            e = j + 3;
            break;
          }
        }
        i = e;
        continue;
      }
      if (i + 1 < n && (d[i + 1] === BANG || d[i + 1] === QMARK)) {
        i = findFrom(d, i + 1, GT) + 1;
        continue;
      }
      const closing = i + 1 < n && d[i + 1] === SLASH;
      const ns = closing ? i + 2 : i + 1;
      if (ns >= n || !((d[ns]! >= 97 && d[ns]! <= 122) || (d[ns]! >= 65 && d[ns]! <= 90))) {
        text.pushByte(LT);
        i += 1;
        continue;
      }
      let ne = ns;
      while (ne < n && isNameChar(d[ne]!)) ne += 1;
      const nameBytes = new Bytes(ne - ns);
      for (let j = ns; j < ne; j++) nameBytes.pushByte(lower(d[j]!));
      const nm = new TextDecoder().decode(nameBytes.view());
      const isA = !closing && nm === "a";
      let j = ne;
      let q = 0;
      let tagEnd = n;
      while (j < n) {
        if (q !== 0) {
          if (d[j] === q) q = 0;
          j += 1;
          continue;
        }
        if (d[j] === GT) {
          tagEnd = j + 1;
          break;
        }
        if (
          isA &&
          (d[j] === 104 || d[j] === 72) &&
          j + 4 <= n &&
          lower(d[j + 1]!) === 114 &&
          lower(d[j + 2]!) === 101 &&
          lower(d[j + 3]!) === 102 &&
          (j === ne || isSpace(d[j - 1]!) || d[j - 1] === SLASH || d[j - 1] === DQ || d[j - 1] === SQ)
        ) {
          let k = j + 4;
          while (k < n && isSpace(d[k]!)) k += 1;
          if (k < n && d[k] === EQ) {
            let v = k + 1;
            while (v < n && isSpace(d[v]!)) v += 1;
            if (v < n && (d[v] === DQ || d[v] === SQ)) {
              const ve = findFrom(d, v + 1, d[v]!);
              const lb = new Bytes();
              decodeInto(d, v + 1, ve, lb);
              links.push(lb.toBytes());
              j = ve < n ? ve + 1 : n;
              q = 0;
              continue;
            }
            let ve = v;
            while (ve < n && !isSpace(d[ve]!) && d[ve] !== GT) ve += 1;
            const lb = new Bytes();
            decodeInto(d, v, ve, lb);
            links.push(lb.toBytes());
            j = ve;
            q = 0;
            continue;
          }
          j = j + 4;
          q = 0;
          continue;
        }
        if (d[j] === DQ || d[j] === SQ) {
          q = d[j]!;
          j += 1;
          continue;
        }
        j += 1;
      }
      flushWords(text.view(), words);
      text.clear();
      if (!closing && (nm === "script" || nm === "style")) {
        const c = findClose(d, tagEnd, nm);
        const after = c < n ? findFrom(d, c, GT) + 1 : n;
        i = after;
        continue;
      }
      i = tagEnd;
      continue;
    }
    const e = findFrom(d, i, LT);
    decodeInto(d, i, e, text);
    i = e;
  }
  flushWords(text.view(), words);
  return buildOutput(words, links);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: false });

/** JS path used by the UI and the benchmark: UTF-8 encode, extract, decode. */
export function extractHtml(html: string): string {
  return decoder.decode(extractHtmlBytes(encoder.encode(html)));
}

export type ExtractSummary = {
  words: string[];
  links: string[];
  raw: string;
};

export function parseExtractOutput(raw: string): ExtractSummary {
  const lines = raw.split("\n");
  if (lines.length < 2 || !lines[0]?.startsWith("W ")) {
    throw new Error("extract output missing W header");
  }
  const wordCount = Number(lines[0].slice(2));
  const words = lines.slice(1, 1 + wordCount);
  const linkHeader = lines[1 + wordCount];
  if (!linkHeader?.startsWith("L ")) {
    throw new Error("extract output missing L header");
  }
  const linkCount = Number(linkHeader.slice(2));
  const links = lines.slice(2 + wordCount, 2 + wordCount + linkCount);
  return { words, links, raw };
}
