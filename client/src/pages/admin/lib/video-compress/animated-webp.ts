/**
 * Joins still WebP pictures of one size into a moving one (S15.25): no browser makes an animated WebP
 * itself. https://developers.google.com/speed/webp/docs/riff_container
 */
export function animatedWebp(
  frames: readonly Uint8Array[],
  { width, height, ms }: { width: number; height: number; ms: number },
): Uint8Array<ArrayBuffer> {
  const canvas = concat([
    // The flag of an animation, three empty bytes, then the size less one
    [0x02, 0, 0, 0],
    int24(width - 1),
    int24(height - 1),
  ]);
  const body = concat([
    text('WEBP'),
    chunk('VP8X', canvas),
    // No background, and it begins again without end
    chunk('ANIM', new Uint8Array(6)),
    ...frames.map(frame =>
      chunk(
        'ANMF',
        concat([
          new Uint8Array(6),
          int24(width - 1),
          int24(height - 1),
          int24(ms),
          // Every frame replaces the one before it
          [0x02],
          picture(frame),
        ]),
      ),
    ),
  ]);
  return concat([text('RIFF'), int32(body.length), body]);
}

/** The pixels of a still WebP, without its frame and the notes beside it. */
function picture(webp: Uint8Array): Uint8Array {
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  const parts: Uint8Array[] = [];
  for (let at = 12; at + 8 <= webp.length;) {
    const name = String.fromCharCode(...webp.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    if (['ALPH', 'VP8 ', 'VP8L'].includes(name)) {
      parts.push(chunk(name, webp.subarray(at + 8, at + 8 + size)));
    }
    at += 8 + size + (size % 2);
  }
  if (!parts.length) throw new Error('Not a WebP');
  return concat(parts);
}

type Bytes = Uint8Array | readonly number[];

const text = (value: string) => [...value].map(c => c.charCodeAt(0));
const int24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const int32 = (n: number) => [...int24(n), (n >>> 24) & 0xff];

/** A chunk of an odd length has one byte after it. */
const chunk = (name: string, body: Uint8Array) =>
  concat([
    text(name),
    int32(body.length),
    body,
    new Uint8Array(body.length % 2),
  ]);

function concat(parts: readonly Bytes[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
