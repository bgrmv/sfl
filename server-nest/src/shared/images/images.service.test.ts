import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ImagesService, squareOf } from './images.service';
import { clockOf, dateInName, earliestExifDate } from './taken-at';

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#24c' } });

describe('ImagesService', () => {
  let dir: string;
  let images: ImagesService;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'sfl-images-'));
    images = new ImagesService({ getOrThrow: () => dir } as never);
    await images.onModuleInit();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('no copy keeps the EXIF with the place, the turn of the camera is applied, the day is read', async () => {
    const jpeg = await picture(1200, 800)
      .withExif({
        IFD0: { DateTime: '2026:05:02 10:00:00' },
        IFD2: { DateTimeOriginal: '2026:04:25 18:30:00' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '56/1 57/1 0/1' },
      })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    // The input really has them, or the test proves nothing
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();

    const { variants, takenAt } = await images.storePhoto(jpeg, 'a');

    expect(variants.map(v => v.size)).toEqual([320, 640, 1280]);
    for (const { size, width, height } of variants) {
      const meta = await sharp(
        await readFile(images.copyPath('a', size)),
      ).metadata();
      expect(meta).toMatchObject({ format: 'webp', width, height });
      expect(meta.exif).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
      expect(height).toBeGreaterThan(width);
    }
    expect(takenAt?.toISOString()).toBe('2026-04-25T18:30:00.000Z');
  });

  it('a WebP compressed at home is the largest copy as it came; one with EXIF is not (S15.23)', async () => {
    const ready = await picture(1600, 900).webp({ quality: 70 }).toBuffer();
    const { variants, bytes } = await images.storePhoto(ready, 'ready');
    expect(variants.map(v => v.size)).toEqual([320, 640, 1280, 2560]);
    expect(variants[3]).toEqual({ size: 2560, width: 1600, height: 900 });
    const largest = await readFile(images.copyPath('ready', 2560));
    expect(ready.equals(largest)).toBe(true);
    expect(bytes).toBeGreaterThan(ready.length);

    const told = await picture(300, 200)
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '56/1 57/1 0/1' } })
      .webp()
      .toBuffer();
    await images.storePhoto(told, 'told');
    const copy = await readFile(images.copyPath('told', 320));
    expect((await sharp(copy).metadata()).exif).toBeUndefined();
    const large = await picture(3000, 1000).webp().toBuffer();
    expect((await images.storePhoto(large, 'large')).variants[3].width).toBe(
      2560,
    );
  });

  describe('moving (S15.23)', () => {
    const frames = (width: number, height: number, count: number) =>
      sharp(
        Buffer.from(
          Array.from({ length: width * height * 3 * count }, (_, i) =>
            Math.floor(i / (width * height * 3)) % 2 ? 40 : 200,
          ),
        ),
        {
          raw: {
            width,
            height: height * count,
            channels: 3,
            pageHeight: height,
          },
        },
      );

    it('a GIF becomes a small animated WebP, a good WebP stays as it came', async () => {
      const gif = await frames(900, 300, 3).gif().toBuffer();
      const made = await images.moving(gif);
      expect(await sharp(made!, { animated: true }).metadata()).toMatchObject({
        format: 'webp',
        pages: 3,
        width: 640,
        pageHeight: 213,
        loop: 0,
      });
      const webp = await frames(48, 27, 2).webp().toBuffer();
      expect(webp.equals((await images.moving(webp))!)).toBe(true);
      const told = await frames(48, 27, 2)
        .withExif({ IFD0: { Model: 'Phone' } })
        .webp()
        .toBuffer();
      const clean = await images.moving(told);
      expect((await sharp(clean!).metadata()).exif).toBeUndefined();
      // The still copies are made of the first frame
      const { variants } = await images.storePhoto(gif, 'gif');
      expect(variants[0]).toEqual({ size: 320, width: 320, height: 107 });
    });

    it('a still picture does not move; too many frames are refused', async () => {
      expect(await images.moving(await frames(9, 9, 1).gif().toBuffer())).toBe(
        null,
      );
      expect(await images.moving(await picture(9, 9).png().toBuffer())).toBe(
        null,
      );
      const long = await frames(4, 4, 301).gif().toBuffer();
      await expect(images.moving(long)).rejects.toThrow('too long');
    });
  });

  it('the day is read from the name the script gives; a moment is told by the clock of Riga', () => {
    expect(dateInName('video-2026-12-27_20-14-15-2.webm')).toEqual(
      new Date('2026-12-27T20:14:15Z'),
    );
    for (const name of [
      'IMG_1.webp',
      'photo-2026-13-27_20-14-15.webp',
      'photo-2999-01-01_00-00-00.webp',
      undefined,
    ]) {
      expect(dateInName(name)).toBeNull();
    }
    expect(clockOf(new Date('2026-12-27T18:14:15Z'))).toEqual(
      new Date('2026-12-27T20:14:15Z'),
    );
    expect(clockOf(new Date('2026-06-27T18:14:15Z'))).toEqual(
      new Date('2026-06-27T21:14:15Z'),
    );
  });

  it('a small photo is not made larger', async () => {
    const { variants } = await images.storePhoto(
      await picture(200, 100).png().toBuffer(),
      'small',
    );
    expect(variants).toEqual([{ size: 320, width: 200, height: 100 }]);
  });

  it('a damaged file, too many pixels and an SVG are refused, no file is left', async () => {
    const jpeg = await picture(900, 900).jpeg().toBuffer();
    const huge = await picture(8000, 7000).png().toBuffer();
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    for (const [content, reason] of [
      [jpeg.subarray(0, jpeg.length / 2), /damaged/],
      [huge, /50 megapixels/],
      [svg, /Only JPEG/],
    ] as const) {
      await expect(images.storePhoto(content, 'x')).rejects.toThrow(reason);
    }
    expect(await images.files()).toEqual([]);
  });

  it('photos are read one at a time, and a bad one does not stop the next', async () => {
    let now = 0;
    let most = 0;
    const read = images['read'].bind(images);
    images['read'] = async content => {
      most = Math.max(most, ++now);
      try {
        return await read(content);
      } finally {
        now--;
      }
    };
    const good = await picture(400, 400).png().toBuffer();
    const results = await Promise.allSettled([
      images.storePhoto(good, '1'),
      images.storePhoto(Buffer.from('bad'), '2'),
      images.storePhoto(good, '3'),
    ]);
    expect(results.map(r => r.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
    ]);
    expect(most).toBe(1);
  });

  it('an avatar is the chosen square in four sizes; removing takes all of them', async () => {
    // The left half is red, the right one is blue
    const photo = await picture(400, 200)
      .composite([
        {
          input: {
            create: {
              width: 200,
              height: 200,
              channels: 3,
              background: '#f00',
            },
          },
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer();

    const value = await images.storeAvatar(photo, { x: 0, y: 0, size: 1 });

    const key = value.replace('avatars/', '');
    expect(await images.files()).toHaveLength(4);
    const { data, info } = await sharp(
      await readFile(images.avatarPath(key, 64)),
    )
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([64, 64]);
    expect(data[0]).toBeGreaterThan(200);
    expect(data[2]).toBeLessThan(60);

    await images.removeAvatar('https://pic.example/a.png');
    await images.removeAvatar('avatars/../../etc');
    expect(await images.files()).toHaveLength(4);
    await images.removeAvatar(value);
    expect(await images.files()).toEqual([]);
  });
});

describe('squareOf', () => {
  it('the middle without a choice, always inside the photo', () => {
    expect(squareOf(400, 200)).toEqual({
      left: 100,
      top: 0,
      width: 200,
      height: 200,
    });
    expect(squareOf(400, 200, { x: 0.9, y: 0.9, size: 0.5 })).toEqual({
      left: 300,
      top: 100,
      width: 100,
      height: 100,
    });
  });
});

describe('earliestExifDate', () => {
  it('a clock that was never set is not a date', () => {
    expect(earliestExifDate(undefined)).toBeNull();
    expect(
      earliestExifDate(Buffer.from('0000:00:00 00:00:00 1970:01:01 00:00:00')),
    ).toBeNull();
  });
});
