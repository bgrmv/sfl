import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readVideo } from '../../src/shared/video/video';
import { mp4 } from '../helpers/mp4';
import { element, webm, webmTrack } from '../helpers/webm';

describe('readVideo: the headers of a WebM (S15.23)', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-webm-'));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  const read = async (content: Buffer) => {
    const path = join(dir, 'video.webm');
    await writeFile(path, content);
    const file = await open(path);
    try {
      return await readVideo(file, content.length);
    } finally {
      await file.close();
    }
  };

  it('tells the length, the size and the moment it was recorded; the bytes tell the format', async () => {
    expect(await read(webm({ takenAt: '2026-12-27T18:14:15Z' }))).toEqual({
      format: 'webm',
      duration: 75,
      width: 1280,
      height: 720,
      takenAt: new Date('2026-12-27T18:14:15Z'),
    });
    expect(
      await read(webm({ video: 'V_VP8', audio: null, seconds: 0.2 })),
    ).toMatchObject({ duration: 1, takenAt: null });
    expect(await read(mp4())).toMatchObject({ format: 'mp4' });
    // A clock that was never set
    expect(await read(webm({ takenAt: '1980-01-01T00:00:00Z' }))).toMatchObject(
      { takenAt: null },
    );
  });

  it.each([
    ['AV1', webm({ video: 'V_AV1' }), 'VP9'],
    ['another sound', webm({ audio: 'A_AAC' }), 'Opus'],
    ['a picture over the limit', webm({ width: 1920 }), '1280 px'],
    ['the place', webm({ tags: ['LOCATION'] }), 'where'],
    ['a tag of a phone', webm({ tags: ['MODEL'] }), 'data of a phone'],
    [
      'subtitles',
      webm({ inTracks: [webmTrack(17, 'S_TEXT/UTF8')] }),
      'data of a phone',
    ],
    [
      'an attached file',
      webm({ inSegment: [element(0x1941a469)] }),
      'data of a phone',
    ],
    [
      'something after the end',
      Buffer.concat([webm(), Buffer.from('more')]),
      'data of a phone',
    ],
    [
      'two pictures',
      webm({ inTracks: [webmTrack(1, 'V_VP9')] }),
      'One picture',
    ],
    ['no list of moments', webm({ cues: false }), 'rewound'],
    ['a cut file', webm().subarray(0, -500), 'damaged'],
    ['no length', webm({ seconds: 0 }), 'damaged'],
    ['only the first bytes', webm().subarray(0, 6), 'damaged'],
    ['a Matroska', webm({ docType: 'matroska' }), 'MP4 or a WebM'],
  ])('refuses %s and tells what to do', async (_name, content, reason) => {
    await expect(read(content)).rejects.toThrow(reason);
    await expect(read(content)).rejects.toThrow('sfl-video.cmd');
  });

  it('refuses a live recording: it cannot be rewound', async () => {
    const content = webm();
    const at = content.indexOf('18538067', 0, 'hex') + 4;
    content.writeUInt8(1, at);
    content.fill(0xff, at + 1, at + 8);
    await expect(read(content)).rejects.toThrow('rewound');
  });
});
