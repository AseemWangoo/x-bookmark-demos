export type CodecLike = { mimeType: string };

export function orderCodecsForLive<T extends CodecLike>(codecs: T[]): T[] {
  const h264 = codecs.filter((codec) => codec.mimeType.toLowerCase() === "video/h264");
  const rest = codecs.filter((codec) => codec.mimeType.toLowerCase() !== "video/h264");
  return [...h264, ...rest];
}

export function offerIncludesH264(sdp: string): boolean {
  return /m=video/i.test(sdp) && /H264/i.test(sdp);
}

export function offerIncludesAudio(sdp: string): boolean {
  return /m=audio/i.test(sdp);
}
