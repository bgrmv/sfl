import { describe, expect, it } from 'vitest';
import { animatedWebp } from './animated-webp';

/** A still WebP: a note, then pixels of an odd length. */
const still = (pixel: number) => {
  const bytes = (s: string) => [...s].map(c => c.charCodeAt(0));
  return new Uint8Array([
    ...bytes('RIFF'), 0, 0, 0, 0, ...bytes('WEBP'),
    ...bytes('EXIF'), 1, 0, 0, 0, 9, 0,
    ...bytes('VP8 '), 3, 0, 0, 0, pixel, pixel, pixel, 0,
  ]); // prettier-ignore
};
const chunks = (file: Uint8Array) => {
  const view = new DataView(file.buffer);
  const found: { name: string; at: number; size: number }[] = [];
  for (let at = 12; at < file.length;) {
    const name = String.fromCharCode(...file.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    found.push({ name, at: at + 8, size });
    at += 8 + size + (size % 2);
  }
  return found;
};

describe('animatedWebp', () => {
  it('joins the frames, with their size and time, without the notes', () => {
    const file = animatedWebp([still(1), still(2)], {
      width: 480,
      height: 270,
      ms: 100,
    });
    expect(new DataView(file.buffer).getUint32(4, true)).toBe(file.length - 8);
    const found = chunks(file);
    expect(found.map(c => c.name)).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF']);
    const second = file.subarray(found[3].at, found[3].at + found[3].size);
    expect([...second.subarray(6, 16)]).toEqual([
      479 & 255,
      1,
      0,
      269 & 255,
      1,
      0,
      100,
      0,
      0,
      2,
    ]);
    expect(String.fromCharCode(...second.subarray(16, 20))).toBe('VP8 ');
    expect([...second.subarray(24, 28)]).toEqual([2, 2, 2, 0]);
    expect(second.length).toBe(28);
  });

  it('refuses what is not a WebP', () => {
    expect(() =>
      animatedWebp([new Uint8Array(20)], { width: 2, height: 2, ms: 1 }),
    ).toThrow();
  });
});
