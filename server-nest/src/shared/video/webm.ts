import type { FileHandle } from 'node:fs/promises';

import {
  factsFrom,
  HEADERS_MAX,
  PARTS_MAX,
  PLACE,
  refuse,
  type VideoFacts,
} from './facts';

/** The elements of Matroska that are read here: https://www.rfc-editor.org/rfc/rfc9559 */
const ID = {
  ebml: 0x1a45dfa3,
  docType: 0x4282,
  segment: 0x18538067,
  seekHead: 0x114d9b74,
  info: 0x1549a966,
  scale: 0x2ad7b1,
  duration: 0x4489,
  date: 0x4461,
  tracks: 0x1654ae6b,
  track: 0xae,
  trackType: 0x83,
  codec: 0x86,
  video: 0xe0,
  width: 0xb0,
  height: 0xba,
  tags: 0x1254c367,
  tag: 0x7373,
  simpleTag: 0x67c8,
  tagName: 0x45a3,
  cluster: 0x1f43b675,
  cues: 0x1c53bb6b,
  void: 0xec,
  crc: 0xbf,
} as const;
/** Chapters and attached files are not needed to show a video. */
const TOP = new Set<number>([
  ID.seekHead,
  ID.info,
  ID.tracks,
  ID.tags,
  ID.cluster,
  ID.cues,
  ID.void,
  ID.crc,
]);
/** What ffmpeg writes itself; a tag of another name came from the phone. */
const TAGS = new Set([
  'ENCODER',
  'DURATION',
  'HANDLER_NAME',
  'VENDOR_ID',
  'MAJOR_BRAND',
  'MINOR_VERSION',
  'COMPATIBLE_BRANDS',
]);
/** Times of Matroska begin here. */
const EPOCH = Date.UTC(2001, 0);

interface Element {
  id: number;
  start: number;
  /** `null`: the size is not told, as in a live recording. */
  end: number | null;
}

export const isEbml = (head: Buffer) =>
  head.length >= 4 && head.readUInt32BE(0) === ID.ebml;

/**
 * What is in a WebM, by its headers and without ffmpeg (S15.23), with the rules of `readMp4`: one
 * VP8 or VP9 track with at most one of Opus or Vorbis, and nothing that tells about the phone.
 */
export async function readWebm(
  file: FileHandle,
  size: number,
): Promise<VideoFacts> {
  try {
    return await read(file, size);
  } catch (error) {
    // A header shorter than its fields
    if (error instanceof RangeError) return refuse('The file is damaged');
    throw error;
  }
}

async function read(file: FileHandle, size: number): Promise<VideoFacts> {
  const at = async (offset: number): Promise<Element> => {
    const head = Buffer.alloc(12);
    const { bytesRead } = await file.read(head, 0, 12, offset);
    const { id, start, end } = elementAt(head.subarray(0, bytesRead), 0);
    return { id, start: offset + start, end: end && offset + end };
  };
  const body = async ({ start, end }: Element) => {
    if (!end || end > size || end - start > HEADERS_MAX) {
      return refuse('The file is damaged');
    }
    const bytes = Buffer.alloc(end - start);
    await file.read(bytes, 0, bytes.length, start);
    return bytes;
  };

  const first = await at(0);
  const kind = first.id === ID.ebml && textOf(await body(first), ID.docType);
  if (kind !== 'webm') refuse('It is not an MP4 or a WebM');
  const segment = await at(first.end!);
  if (segment.id !== ID.segment) return refuse('The file is damaged');
  if (!segment.end) return refuse('It cannot be rewound');
  if (segment.end > size) return refuse('The file is damaged');
  if (segment.end < size) return refuse('It has data of a phone');

  const found = new Map<number, Buffer>();
  const seen = new Set<number>();
  let parts = 0;
  for (let offset = segment.start; offset < size;) {
    const part = await at(offset);
    if (!TOP.has(part.id)) return refuse('It has data of a phone');
    if (!part.end) return refuse('It cannot be rewound');
    if (part.end > size || ++parts > PARTS_MAX) {
      return refuse('The file is damaged');
    }
    seen.add(part.id);
    if (part.id === ID.tags) checkTags(await body(part));
    if (part.id === ID.info || part.id === ID.tracks) {
      if (found.has(part.id)) return refuse('The file is damaged');
      found.set(part.id, await body(part));
    }
    offset = part.end;
  }
  const info = found.get(ID.info);
  const tracks = found.get(ID.tracks);
  if (!info || !tracks || !seen.has(ID.cluster)) {
    return refuse('The file is damaged');
  }
  // Without the list of moments a browser plays only from the beginning
  if (!seen.has(ID.cues)) return refuse('It cannot be rewound');
  if (PLACE.test(info.toString('latin1'))) {
    refuse('It tells where it was taken');
  }
  const scale = numberOf(info, ID.scale) ?? 1_000_000;
  const length = child(info, ID.duration);
  const seconds = length ? (floatOf(length) * scale) / 1e9 : 0;
  const date = child(info, ID.date);
  return factsFrom(
    seconds,
    pictureOf(tracks),
    date?.length === 8
      ? new Date(EPOCH + Number(date.readBigInt64BE() / 1_000_000n))
      : null,
  );
}

function pictureOf(tracks: Buffer) {
  const pictures: Buffer[] = [];
  let sounds = 0;
  for (const track of children(tracks, ID.track)) {
    const codec = textOf(track, ID.codec);
    const type = numberOf(track, ID.trackType);
    if (type === 1) {
      if (!/^V_VP[89]$/.test(codec)) refuse('The picture is not VP9 or VP8');
      pictures.push(track);
    } else if (type === 2) {
      if (!/^A_(OPUS|VORBIS)$/.test(codec)) refuse('The sound is not Opus');
      sounds += 1;
    } else {
      refuse('It has data of a phone');
    }
  }
  if (pictures.length !== 1 || sounds > 1) {
    refuse('One picture and one sound are needed');
  }
  const video = child(pictures[0], ID.video) ?? Buffer.alloc(0);
  return {
    width: numberOf(video, ID.width) ?? 0,
    height: numberOf(video, ID.height) ?? 0,
  };
}

function checkTags(tags: Buffer) {
  const check = (parent: Buffer) => {
    for (const tag of children(parent, ID.simpleTag)) {
      const name = textOf(tag, ID.tagName);
      if (PLACE.test(name)) refuse('It tells where it was taken');
      if (!TAGS.has(name.toUpperCase())) refuse('It has data of a phone');
      check(tag);
    }
  };
  children(tags, ID.tag).forEach(check);
}

function children(parent: Buffer, id: number): Buffer[] {
  const found: Buffer[] = [];
  for (let at = 0; at < parent.length;) {
    const element = elementAt(parent, at);
    if (!element.end || element.end > parent.length) {
      return refuse('The file is damaged');
    }
    if (element.id === id) {
      found.push(parent.subarray(element.start, element.end));
    }
    at = element.end;
  }
  return found;
}

const child = (parent: Buffer, id: number): Buffer | undefined =>
  children(parent, id)[0];

const textOf = (parent: Buffer, id: number) =>
  (child(parent, id)?.toString('latin1') ?? '').replace(/\0+$/, '');

function numberOf(parent: Buffer, id: number): number | undefined {
  const bytes = child(parent, id);
  return bytes?.length ? bytes.readUIntBE(0, bytes.length) : undefined;
}

const floatOf = (bytes: Buffer) =>
  bytes.length === 4 ? bytes.readFloatBE() : bytes.readDoubleBE();

/** The id with its marker, then the size: both say their own length by the zeros they begin with. */
function elementAt(bytes: Buffer, at: number): Element {
  const idLength = Math.clz32(bytes.readUInt8(at)) - 23;
  if (idLength > 4) return refuse('The file is damaged');
  const id = bytes.readUIntBE(at, idLength);
  const from = at + idLength;
  const lead = bytes.readUInt8(from);
  const length = Math.clz32(lead) - 23;
  if (length > 8) return refuse('The file is damaged');
  let size = BigInt(lead & (0xff >> length));
  for (let i = 1; i < length; i++) {
    size = (size << 8n) | BigInt(bytes.readUInt8(from + i));
  }
  const start = from + length;
  const unknown = size === (1n << BigInt(7 * length)) - 1n;
  return { id, start, end: unknown ? null : start + Number(size) };
}
