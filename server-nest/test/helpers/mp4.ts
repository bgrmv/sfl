/** A small MP4 made by hand: what the server reads of a video is only its headers (S15.20). */
export const box = (type: string, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};

export interface Mp4Look {
  video?: string;
  audio?: string | null;
  width?: number;
  height?: number;
  /** A quarter turn written beside the picture, as a phone does. */
  turned?: boolean;
  seconds?: number;
  /** More boxes: at the end of `moov` and of the file. */
  inMoov?: Buffer[];
  atEnd?: Buffer[];
}

let made = 0;

const track = (kind: string, codec: string, look: Mp4Look = {}) => {
  const { width = 0, height = 0, turned } = look;
  const tkhd = Buffer.alloc(84);
  const one = 0x10000;
  const matrix = turned
    ? [0, one, 0, -one, 0, 0, 0, 0, 0x40000000]
    : [one, 0, 0, 0, one, 0, 0, 0, 0x40000000];
  matrix.forEach((v, i) => tkhd.writeInt32BE(v, 40 + i * 4));
  tkhd.writeUInt32BE(width * one, 76);
  tkhd.writeUInt32BE(height * one, 80);
  const hdlr = Buffer.alloc(24);
  hdlr.write(kind, 8, 'latin1');
  const entry = Buffer.alloc(78);
  entry.writeUInt16BE(width, 24);
  entry.writeUInt16BE(height, 26);
  const stsd = Buffer.alloc(8);
  stsd.writeUInt32BE(1, 4);
  return box(
    'trak',
    box('tkhd', tkhd),
    box(
      'mdia',
      box('hdlr', hdlr),
      box('minf', box('stbl', box('stsd', stsd, box(codec, entry)))),
    ),
  );
};

/** A track of the data of a phone: where it was, how it was held. */
export const dataTrack = () => track('meta', 'mebx');

export function mp4(look: Mp4Look = {}): Buffer {
  const { video = 'avc1', audio = 'mp4a', seconds = 75 } = look;
  const size = { width: 1280, height: 720, ...look };
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(seconds * 1000, 16);
  // Every file is another one: the same bytes are not kept twice
  const bytes = Buffer.alloc(2000, `sample ${++made} `);
  return Buffer.concat([
    box('ftyp', Buffer.from('isom\0\0\x02\0isomavc1mp41')),
    box(
      'moov',
      box('mvhd', mvhd),
      track('vide', video, size),
      ...(audio ? [track('soun', audio)] : []),
      ...(look.inMoov ?? []),
    ),
    box('mdat', bytes),
    ...(look.atEnd ?? []),
  ]);
}
