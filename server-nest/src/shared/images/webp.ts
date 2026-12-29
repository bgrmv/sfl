/** The parts of a WebP: https://developers.google.com/speed/webp/docs/riff_container */
export interface WebpChunk {
  name: string;
  at: number;
  size: number;
}

/** `null`: the file is cut, or longer than it says. */
export function chunksOf(content: Buffer): WebpChunk[] | null {
  const end = content.readUInt32LE(4) + 8;
  if (end !== content.length) return null;
  const chunks: WebpChunk[] = [];
  for (let at = 12; at < end;) {
    if (at + 8 > end) return null;
    const size = content.readUInt32LE(at + 4);
    if (at + 8 + size > end) return null;
    chunks.push({
      name: content.toString('latin1', at, at + 4),
      at: at + 8,
      size,
    });
    // A chunk of an odd length has one byte after it
    at += 8 + size + (size % 2);
  }
  return chunks;
}

/** One picture and nothing beside it, no EXIF: it can be shown as it came (S15.23). */
export const isPlainWebp = (content: Buffer) =>
  !!chunksOf(content)?.every(c =>
    ['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP'].includes(c.name),
  );
