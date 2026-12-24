import { describe, expect, it } from 'vitest';
import { photoSize, placeFor } from './server-plan';

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const disk = { total: 50 * GB, used: 8 * GB, free: 42 * GB };
const sum = (files: number, bytes: number) => ({ files, bytes });

describe('placeFor: ten years of photos and videos on the disk of today', () => {
  it('the copies alone fit', () => {
    expect(placeFor(5 * GB, disk)).toEqual({
      fits: true,
      share: 0.26,
      plan: null,
    });
  });

  it('the clips need a larger plan, the originals a larger one still', () => {
    expect(placeFor(56 * GB, disk).plan?.name).toBe('POWER');
    expect(placeFor(76 * GB, disk).plan?.name).toBe('EXTRA');
  });

  it('nothing is large enough', () => {
    const place = placeFor(500 * GB, disk);
    expect(place.fits).toBe(false);
    expect(place.plan).toBeNull();
  });
});

describe('photoSize', () => {
  const media = {
    dir: '/data/media',
    originals: sum(20, 60 * MB),
    copies: sum(80, 10 * MB),
    avatars: sum(0, 0),
    videos: sum(0, 0),
    unknown: sum(0, 0),
    limit: 0,
  };

  it('is the mean of the photos on the server', () => {
    expect(photoSize(media)).toEqual({
      original: 3 * MB,
      copies: MB / 2,
    });
  });

  it('is unknown while there are few photos', () => {
    const few = { ...media, originals: sum(19, 60 * MB) };
    expect(photoSize(few)).toBeNull();
  });
});
