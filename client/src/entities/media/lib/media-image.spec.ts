import type { MediaDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { mediaLoader, mediaSrc, mediaWidths } from './media-image';

/** A tall photo: the copies are named by the long side, a screen asks by the width. */
const m = {
  id: 'a',
  key: 'k',
  variants: [
    { size: 320, width: 240, height: 320 },
    { size: 640, width: 480, height: 640 },
    { size: 1280, width: 960, height: 1280 },
  ],
} as unknown as MediaDTO;
const at = (width?: number) =>
  mediaLoader({ src: mediaSrc(m), width }).match(/size=(\d+)&key=k$/)?.[1];

describe('the copies for NgOptimizedImage (S15.29)', () => {
  it('every width of the list leads to its own copy', () => {
    expect(mediaWidths(m)).toBe('240w, 480w, 960w');
    expect([240, 480, 960].map(at)).toEqual(['320', '640', '1280']);
  });

  it('without a width, or over the largest: the large copy', () => {
    expect(at()).toBe('1280');
    expect(at(2000)).toBe('1280');
  });
});
