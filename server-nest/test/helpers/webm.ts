/** A small WebM made by hand: what the server reads of a video is only its headers (S15.23). */
export const element = (id: number, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  const name = Buffer.from(id.toString(16), 'hex');
  const size = Buffer.alloc(8);
  size.writeBigUInt64BE(BigInt(body.length));
  size[0] = 1;
  return Buffer.concat([name, size, body]);
};
const text = (id: number, value: string) => element(id, Buffer.from(value));
const number = (id: number, value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return element(id, bytes);
};

export interface WebmLook {
  docType?: string;
  video?: string;
  audio?: string | null;
  width?: number;
  height?: number;
  seconds?: number;
  takenAt?: string;
  /** Names of tags beside the one of ffmpeg. */
  tags?: string[];
  cues?: boolean;
  /** More elements of the segment and of the list of tracks. */
  inSegment?: Buffer[];
  inTracks?: Buffer[];
}

export const webmTrack = (type: number, codec: string, ...more: Buffer[]) =>
  element(0xae, number(0x83, type), text(0x86, codec), ...more);

let made = 0;

export function webm(look: WebmLook = {}): Buffer {
  const { video = 'V_VP9', audio = 'A_OPUS', seconds = 75, cues = true } = look;
  const { width = 1280, height = 720, tags = [] } = look;
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(seconds * 1000);
  const date = Buffer.alloc(8);
  if (look.takenAt) {
    const ms = Date.parse(look.takenAt) - Date.UTC(2001, 0);
    date.writeBigInt64BE(BigInt(ms) * 1_000_000n);
  }
  return Buffer.concat([
    element(0x1a45dfa3, text(0x4282, look.docType ?? 'webm')),
    element(
      0x18538067,
      element(
        0x1549a966,
        number(0x2ad7b1, 1_000_000),
        element(0x4489, duration),
        ...(look.takenAt ? [element(0x4461, date)] : []),
      ),
      element(
        0x1654ae6b,
        webmTrack(
          1,
          video,
          element(0xe0, number(0xb0, width), number(0xba, height)),
        ),
        ...(audio ? [webmTrack(2, audio)] : []),
        ...(look.inTracks ?? []),
      ),
      element(
        0x1254c367,
        element(
          0x7373,
          ...['ENCODER', ...tags].map(name =>
            element(0x67c8, text(0x45a3, name)),
          ),
        ),
      ),
      // Every file is another one: the same bytes are not kept twice
      element(0x1f43b675, Buffer.alloc(2000, `sample ${++made} `)),
      ...(cues ? [element(0x1c53bb6b)] : []),
      ...(look.inSegment ?? []),
    ),
  ]);
}
