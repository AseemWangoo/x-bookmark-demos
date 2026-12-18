export function codePointToUtf16Index(text: string, codePointOffset: number): number {
  if (!Number.isFinite(codePointOffset) || codePointOffset <= 0) return 0;
  let codePoints = 0;
  let index = 0;
  while (index < text.length && codePoints < codePointOffset) {
    const code = text.codePointAt(index);
    if (code === undefined) break;
    index += code > 0xffff ? 2 : 1;
    codePoints += 1;
  }
  return index;
}

export function sliceByCodePoints(text: string, start: number, end: number): string {
  const from = codePointToUtf16Index(text, start);
  const to = codePointToUtf16Index(text, end);
  return text.slice(from, to);
}
