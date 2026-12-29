import type { FileHandle } from 'node:fs/promises';

import {
  factsFrom,
  HEADERS_MAX,
  PARTS_MAX,
  PLACE,
  refuse,
  type VideoFacts,
} from './facts';

/** What the script writes at the top of the file; phones add boxes of their own with their data. */
const TOP = new Set(['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide']);
/** Times of an MP4 begin here. */
const EPOCH = Date.UTC(1904, 0);

interface Box {
  type: string;
  /** Where the body begins and the box ends. */
  start: number;
  end: number;
}

/**
 * What is in an MP4, by its headers and without ffmpeg (S15.20): the application has one core and
 * 512 MB. Only the headers are read, never the picture. Anything but one H.264 track with at most
 * one AAC track is refused, and so is a file that tells the place of the shot.
 */
export async function readMp4(
  file: FileHandle,
  size: number,
): Promise<VideoFacts> {
  let moov: Buffer | null = null;
  let media = false;
  let parts = 0;
  for (let at = 0; at < size;) {
    const head = Buffer.alloc(16);
    const { bytesRead } = await file.read(head, 0, 16, at);
    const box = bytesRead >= 8 ? boxAt(head, 0, bytesRead) : null;
    if (!at && box?.type !== 'ftyp') refuse('It is not an MP4 or a WebM');
    // A box longer than the file: the copy was cut
    if (!box || at + box.end > size || ++parts > PARTS_MAX) {
      return refuse('The file is damaged');
    }
    if (!TOP.has(box.type)) refuse('It has data of a phone');
    if (box.type === 'mdat') media = true;
    if (box.type === 'moov') {
      const length = box.end - box.start;
      if (moov || length > HEADERS_MAX) return refuse('The file is damaged');
      moov = Buffer.alloc(length);
      await file.read(moov, 0, length, at + box.start);
    }
    at += box.end;
  }
  if (!moov || !media) return refuse('The file is damaged');
  try {
    return factsOf(moov);
  } catch (error) {
    // A header shorter than its fields
    if (error instanceof RangeError) return refuse('The file is damaged');
    throw error;
  }
}

function factsOf(moov: Buffer): VideoFacts {
  const top = boxesIn(moov);
  const tracks = top.filter(b => b.type === 'trak').map(b => bodyOf(moov, b));
  checkPlace(moov, top);
  const video: Buffer[] = [];
  let sounds = 0;
  for (const track of tracks) {
    checkPlace(track, boxesIn(track));
    const media = inside(track, 'mdia');
    const kind = inside(media, 'hdlr').toString('latin1', 8, 12);
    const codec = inside(media, 'minf', 'stbl', 'stsd').toString(
      'latin1',
      12,
      16,
    );
    if (kind === 'vide') {
      if (codec !== 'avc1') refuse('The picture is not H.264');
      video.push(track);
    } else if (kind === 'soun') {
      if (codec !== 'mp4a') refuse('The sound is not AAC');
      sounds += 1;
    } else {
      refuse('It has data of a phone');
    }
  }
  if (video.length !== 1 || sounds > 1) {
    refuse('One picture and one sound are needed');
  }
  const mvhd = inside(moov, 'mvhd');
  return factsFrom(secondsOf(mvhd), shownSize(video[0]), madeAt(mvhd));
}

/** The descriptions of the file and of a track, and anything a program put there itself. */
function checkPlace(parent: Buffer, boxes: readonly Box[]) {
  for (const box of boxes) {
    if (box.type === 'uuid') refuse('It has data of a phone');
    if (
      (box.type === 'udta' || box.type === 'meta') &&
      PLACE.test(bodyOf(parent, box).toString('latin1'))
    ) {
      refuse('It tells where it was taken');
    }
  }
}

function secondsOf(mvhd: Buffer): number {
  // Version 1 keeps times in 8 bytes
  return mvhd[0] === 1
    ? Number(mvhd.readBigUInt64BE(24)) / mvhd.readUInt32BE(20)
    : mvhd.readUInt32BE(16) / mvhd.readUInt32BE(12);
}

/** Zero when nobody wrote it, as after the script. */
function madeAt(mvhd: Buffer): Date | null {
  const seconds =
    mvhd[0] === 1 ? Number(mvhd.readBigUInt64BE(4)) : mvhd.readUInt32BE(4);
  return seconds ? new Date(EPOCH + seconds * 1000) : null;
}

function shownSize(track: Buffer) {
  const tkhd = inside(track, 'tkhd');
  const at = tkhd[0] === 1 ? 52 : 40;
  const width = tkhd.readUInt32BE(at + 36) >>> 16;
  const height = tkhd.readUInt32BE(at + 40) >>> 16;
  // A quarter turn: the first number of the matrix is 0
  return tkhd.readInt32BE(at) === 0
    ? { width: height, height: width }
    : { width, height };
}

const bodyOf = (parent: Buffer, box: Box) =>
  parent.subarray(box.start, box.end);

/** The body of a box down the path; the first one of the name. */
function inside(parent: Buffer, ...path: string[]): Buffer {
  return path.reduce((body, type) => {
    const box = boxesIn(body).find(b => b.type === type);
    return box ? bodyOf(body, box) : refuse('The file is damaged');
  }, parent);
}

function boxesIn(parent: Buffer): Box[] {
  const boxes: Box[] = [];
  for (let at = 0; at + 8 <= parent.length;) {
    const box = boxAt(parent, at, parent.length);
    if (!box || box.end > parent.length) return refuse('The file is damaged');
    boxes.push(box);
    at = box.end;
  }
  return boxes;
}

/** `null`: the length makes no sense. A length of 0, "to the end of the file", is not used by MP4s of today. */
function boxAt(bytes: Buffer, at: number, have: number): Box | null {
  const type = bytes.toString('latin1', at + 4, at + 8);
  const short = bytes.readUInt32BE(at);
  if (short !== 1) {
    return short >= 8 ? { type, start: at + 8, end: at + short } : null;
  }
  if (at + 16 > have) return null;
  const long = Number(bytes.readBigUInt64BE(at + 8));
  return long >= 16 ? { type, start: at + 16, end: at + long } : null;
}
