import { describe, expect, it } from 'vitest';
import { isLight, previewPlan, videoPlan } from './plan';

describe('videoPlan', () => {
  it('a phone video becomes 1280 px and 30 frames, an upright one too', () => {
    expect(videoPlan({ width: 3840, height: 2160, fps: 59.94 })).toEqual({
      width: 1280,
      height: 720,
      frameRate: 30,
      bitrate: 2_000_000,
    });
    const upright = videoPlan({ width: 1080, height: 1920, fps: 30.02 });
    expect([upright.width, upright.height]).toEqual([720, 1280]);
    expect(upright.frameRate).toBeUndefined();
  });

  it('a small one is not made larger, takes even sides and fewer bits', () => {
    const small = videoPlan({ width: 480, height: 270, fps: 25 });
    expect(small.width).toBe(480);
    expect(small.bitrate).toBe(500_000);
    const odd = videoPlan({ width: 641, height: 359, fps: 25 });
    expect([odd.width % 2, odd.height % 2]).toEqual([0, 0]);
  });
});

describe('isLight', () => {
  const ready = {
    mime: 'video/webm; codecs="vp09"',
    codec: 'vp9',
    width: 1280,
    height: 720,
    bitrate: 2_000_000,
  };
  it('only what the site takes and what weighs little', () => {
    expect(isLight(ready)).toBe(true);
    expect(isLight({ ...ready, mime: 'video/mp4', codec: 'avc' })).toBe(true);
    expect(isLight({ ...ready, mime: 'video/mp4', codec: 'hevc' })).toBe(false);
    expect(isLight({ ...ready, mime: 'video/quicktime' })).toBe(false);
    expect(isLight({ ...ready, width: 1920 })).toBe(false);
    expect(isLight({ ...ready, bitrate: 12_000_000 })).toBe(false);
  });
});

describe('previewPlan', () => {
  const size = { width: 1920, height: 1080 };
  it('five clips of a second, none from the very beginning or end', () => {
    const { times, width, height, ms, cover } = previewPlan(size, 60);
    expect([width, height, ms, cover]).toEqual([480, 270, 100, 30]);
    expect(times).toHaveLength(50);
    expect(times[0]).toBeCloseTo(5.5);
    expect(times[10]).toBeCloseTo(17.5);
    expect(times.at(-1)).toBeCloseTo(54.4);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('a short video goes whole, never past its end', () => {
    expect(previewPlan(size, 3).times).toHaveLength(30);
    const { times } = previewPlan(size, 0.1);
    expect(times.length).toBe(2);
    expect(Math.max(...times)).toBeLessThan(0.1);
  });
});
