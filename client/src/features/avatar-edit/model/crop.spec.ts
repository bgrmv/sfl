import { describe, expect, it } from 'vitest';
import { cropOf, dragged, MIDDLE, placeOf } from './crop';

describe('the square of an avatar', () => {
  it('the middle of a wide photo, all of its height', () => {
    expect(cropOf(MIDDLE, 400, 200)).toEqual({ x: 0.25, y: 0, size: 1 });
  });

  it('the edges stay inside the photo at any zoom', () => {
    const crop = cropOf({ zoom: 2, x: 1, y: 1 }, 400, 200);
    expect(crop).toEqual({ x: 0.75, y: 0.5, size: 0.5 });
  });

  it('the preview shows exactly the square', () => {
    expect(placeOf({ zoom: 2, x: 1, y: 0 }, 400, 200, 100)).toEqual({
      width: 400,
      height: 200,
      left: -300,
      top: -0,
    });
  });

  it('a drag moves the photo under the finger and stops at its edge', () => {
    // The photo is 200 wide in a box of 100: there are 100 pixels to go
    expect(dragged(MIDDLE, 400, 200, 100, 25, 40)).toEqual({
      zoom: 1,
      x: 0.25,
      y: 0.5,
    });
    expect(dragged(MIDDLE, 400, 200, 100, -500, 0).x).toBe(1);
  });
});
