import { describe, expect, it } from 'vitest';
import {
  durationText,
  mediaBox,
  mediaSrcset,
  mediaUrl,
  videoUrl,
} from './media-url';

const variants = [
  { size: 320, width: 320, height: 240 },
  { size: 640, width: 500, height: 375 },
];

describe('the addresses of a photo', () => {
  it('a copy by its size; the key only for a photo that has one', () => {
    expect(mediaUrl({ id: 'a' }, 320)).toMatch(/\/media\/a\/file\?size=320$/);
    expect(mediaUrl({ id: 'a', key: 'k' })).toMatch(/size=640&key=k$/);
  });

  it('a video of this site and its length (S15.20)', () => {
    expect(videoUrl({ id: 'a' })).toMatch(/\/media\/a\/video$/);
    expect(videoUrl({ id: 'a', key: 'k' })).toMatch(/\/video\?key=k$/);
    expect([undefined, 5, 75, 600].map(d => durationText({ duration: d }))) //
      .toEqual(['', '0:05', '1:15', '10:00']);
  });

  it('srcset tells the real widths', () => {
    expect(mediaSrcset({ id: 'a', variants })).toMatch(
      /size=320 320w, .*size=640 500w$/,
    );
    expect(mediaBox({ id: 'a', variants })).toMatchObject({ width: 500 });
    expect(mediaBox({ id: 'a', variants: [] })).toEqual({
      width: 4,
      height: 3,
    });
  });
});
