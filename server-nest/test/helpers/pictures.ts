import sharp from 'sharp';

let made = 0;

/** A new picture every time: the same file is not stored twice (S15.2). */
export function picture(width = 40, height = 30): Promise<Buffer> {
  made += 1;
  const background = { r: made % 256, g: (made >> 8) % 256, b: 90 };
  return sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();
}

/** An animated WebP of two frames, as a moving preview of a video is. */
export const movingPicture = () =>
  sharp(Buffer.alloc(16 * 9 * 2 * 3, 90).fill(200, 432), {
    raw: { width: 16, height: 18, channels: 3, pageHeight: 9 },
  })
    .webp({ loop: 0 })
    .toBuffer();
