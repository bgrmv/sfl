import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { box, dataTrack, mp4 } from '../helpers/mp4';
import { readMp4 } from '../../src/shared/video/mp4';

describe('readMp4: the headers of a video (S15.20)', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-mp4-'));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  const read = async (content: Buffer) => {
    const path = join(dir, 'video.mp4');
    await writeFile(path, content);
    const file = await open(path);
    try {
      return await readMp4(file, content.length);
    } finally {
      await file.close();
    }
  };

  it('tells the length and the size as it is shown', async () => {
    expect(await read(mp4())).toEqual({
      duration: 75,
      width: 1280,
      height: 720,
      takenAt: null,
    });
    expect(await read(mp4({ turned: true, audio: null }))).toMatchObject({
      width: 720,
      height: 1280,
    });
    // Less than half a second is still a video
    expect(await read(mp4({ seconds: 0.2 }))).toMatchObject({ duration: 1 });
  });

  const xyz = box('\xa9xyz', Buffer.from('\0\x12\x15\xc7+56.9500+024.1000/'));
  const apple = Buffer.from('mdta com.apple.quicktime.location.ISO6709 +56.9');
  it.each([
    ['HEVC', mp4({ video: 'hvc1' }), 'H.264'],
    ['another sound', mp4({ audio: 'ac-3' }), 'AAC'],
    ['a picture over the limit', mp4({ width: 1920, height: 1080 }), '1280 px'],
    ['a tall one over the limit', mp4({ width: 608, height: 1282 }), '1280 px'],
    ['the place by Android', mp4({ inMoov: [box('udta', xyz)] }), 'where'],
    ['the place by iPhone', mp4({ inMoov: [box('meta', apple)] }), 'where'],
    ['a track of data', mp4({ inMoov: [dataTrack()] }), 'data of a phone'],
    ['a box of a phone', mp4({ atEnd: [box('sefd')] }), 'data of a phone'],
    ['two pictures', mp4({ inMoov: [mp4Track()] }), 'One picture'],
    ['a cut file', mp4().subarray(0, -500), 'damaged'],
    ['no length', mp4({ seconds: 0 }), 'damaged'],
    ['headers without fields', bare(), 'damaged'],
    ['another container', Buffer.from('\x1aE\xdf\xa3 matroska webm'), 'MP4'],
    ['text', Buffer.from('<script>'), 'MP4'],
  ])('refuses %s and tells what to do', async (_name, content, reason) => {
    await expect(read(content)).rejects.toThrow(reason);
    await expect(read(content)).rejects.toThrow('sfl-video.cmd');
  });
});

/** The video track of another file. */
function mp4Track() {
  const file = mp4({ audio: null });
  const from = file.indexOf('trak') - 4;
  return file.subarray(from, from + file.readUInt32BE(from));
}

function bare() {
  const empty = box('moov', box('mvhd'), mp4Track());
  return Buffer.concat([
    box('ftyp', Buffer.from('isom')),
    empty,
    box('mdat', Buffer.from('x')),
  ]);
}
