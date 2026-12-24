import { describe, expect, it } from 'vitest';
import { diskNeeded, diskShare, mediaPlan } from './disk-plan';

const MB = 1024 ** 2;
const GB = 1024 ** 3;

const TEN_YEARS = {
  weeks: 520,
  photosPerGame: 10,
  videosPerGame: 1,
  originalBytes: 4 * MB,
  copiesBytes: 1 * MB,
  videoBytes: 100 * MB,
};

describe('mediaPlan: the space for the photos and videos of many games', () => {
  it('ten years of 10 photos and a video of 100 MB', () => {
    const plan = mediaPlan(TEN_YEARS);
    expect(plan.photos).toBe(5200);
    expect(plan.videos).toBe(520);
    const gb = plan.options.map(o => [o.store, Math.round(o.bytes / GB)]);
    expect(gb).toEqual([
      ['everything', 76],
      ['copies-and-clips', 56],
      ['copies', 5],
    ]);
  });

  it('nothing planned takes nothing', () => {
    const plan = mediaPlan({ ...TEN_YEARS, weeks: 0 });
    expect(plan.options.every(o => o.bytes === 0)).toBe(true);
  });
});

describe('diskNeeded: a disk is full at 80 %, not at 100 %', () => {
  it('leaves a fifth of the disk free', () => {
    expect(diskNeeded(32 * GB, 8 * GB)).toBe(50 * GB);
  });
});

describe('diskShare: as df counts it', () => {
  it('the part of what files may take, without the reserve of the system', () => {
    expect(diskShare({ used: 40, free: 40 })).toBe(0.5);
  });
  it('an unknown disk is not full', () => {
    expect(diskShare({ used: 0, free: 0 })).toBe(0);
  });
});
