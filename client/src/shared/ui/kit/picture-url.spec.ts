import { describe, expect, it } from 'vitest';
import { pictureSource } from './picture-url';

const KEY = 'avatars/123e4567-e89b-12d3-a456-426614174000';

describe('pictureSource', () => {
  it('a photo of the league comes in four squares, the first that is not smaller is the main one', () => {
    const picture = pictureSource(KEY, 96)!;
    expect(picture.src).toMatch(new RegExp(`/${KEY}/128$`));
    expect(picture.srcset).toContain(`${KEY}/64 64w`);
    expect(picture.srcset).toContain(`${KEY}/512 512w`);
    expect(pictureSource(KEY, 900)!.src).toMatch(/\/512$/);
  });

  it('an address of another site stays as it is; nothing is nothing', () => {
    expect(pictureSource('https://pic.example/a.png', 40)).toEqual({
      src: 'https://pic.example/a.png',
      srcset: null,
    });
    expect(pictureSource(null, 40)).toBeNull();
    expect(pictureSource('', 40)).toBeNull();
  });

  it.each([
    'http://pic.example/a.png',
    '//pic.example/a.png',
    'javascript:alert(1)',
    'data:image/svg+xml,<svg/>',
    'pic.example/a.png',
    'https://',
  ])('%s is not shown: another site only by https (S8.6)', address => {
    expect(pictureSource(address, 40)).toBeNull();
  });
});
