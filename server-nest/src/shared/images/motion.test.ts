import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { checkMotion } from './motion';

/** Frames one under another, as sharp takes an animation. */
const moving = (width = 48, height = 27) =>
  sharp(
    Buffer.from(
      Array.from({ length: width * height * 2 * 3 }, (_, i) =>
        i < width * height * 3 ? 40 : 200,
      ),
    ),
    { raw: { width, height: height * 2, channels: 3, pageHeight: height } },
  );

describe('checkMotion: the moving preview of a video (S15.22)', () => {
  it('takes an animated WebP', async () => {
    const file = await moving().webp({ loop: 0 }).toBuffer();
    expect(() => checkMotion(file)).not.toThrow();
  });

  it('refuses a still one, a large one, one with EXIF, a cut one and another format', async () => {
    const still = await sharp({
      create: { width: 9, height: 9, channels: 3, background: 'red' },
    })
      .webp()
      .toBuffer();
    const good = await moving().webp().toBuffer();
    for (const [file, why] of [
      [still, 'does not move'],
      [await moving(700, 20).webp().toBuffer(), '640 px'],
      [
        await moving()
          .withExif({ IFD0: { Model: 'Phone' } })
          .webp()
          .toBuffer(),
        'data of a phone',
      ],
      [good.subarray(0, -20), 'damaged'],
      [await moving().gif().toBuffer(), 'not a WebP'],
    ] as const) {
      expect(() => checkMotion(file), why).toThrow(why);
    }
  });
});
