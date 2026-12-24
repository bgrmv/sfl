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
