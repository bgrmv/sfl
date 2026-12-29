import { BadRequestException } from '@nestjs/common';

import { detectImageType } from './image-type';
import { chunksOf } from './webp';

/** The long side of a moving preview; the script makes 480 px. */
export const MAX_SIDE = 640;
const ANIMATED = 0x02;

/**
 * An animated WebP as the script makes it (S15.22). It is stored as it came, so it is checked: it
 * moves, it is small, and it has nothing beside the picture (EXIF may tell the place).
 */
export function checkMotion(content: Buffer): void {
  const chunks = detectImageType(content) === 'image/webp' && chunksOf(content);
  if (!chunks) throw refusal('is not a WebP or is damaged');
  const [first] = chunks;
  const frames = chunks.filter(c => c.name === 'ANMF').length;
  if (first?.name !== 'VP8X' || first.size < 10 || frames < 2) {
    throw refusal('does not move');
  }
  const head = content.subarray(first.at, first.at + 10);
  if (!(head[0] & ANIMATED)) throw refusal('does not move');
  if (chunks.some(c => !['VP8X', 'ANIM', 'ANMF'].includes(c.name))) {
    throw refusal('has data of a phone');
  }
  const side = Math.max(head.readUIntLE(4, 3), head.readUIntLE(7, 3)) + 1;
  if (side > MAX_SIDE) throw refusal(`is over ${MAX_SIDE} px`);
}

const refusal = (why: string) =>
  new BadRequestException(
    `The moving preview ${why}: make it with sfl-video.cmd`,
  );
