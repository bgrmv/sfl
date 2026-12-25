import { describe, expect, it } from 'vitest';

import { sharedPlaces } from './places.js';

describe('sharedPlaces (GLOSSARY: the place)', () => {
  it('equal points share a place, the next one counts everybody above: 1, 2, 2, 4', () => {
    expect(sharedPlaces([15, 10, 10, 7])).toEqual([1, 2, 2, 4]);
  });

  it('a shared first place: 1, 1, 1, 4', () => {
    expect(sharedPlaces([10, 10, 10, 9])).toEqual([1, 1, 1, 4]);
  });

  it('different points: 1, 2, 3; nobody: nothing', () => {
    expect(sharedPlaces([3, 2.5, -1])).toEqual([1, 2, 3]);
    expect(sharedPlaces([])).toEqual([]);
  });

  it('halves added in another order are still equal points', () => {
    expect(sharedPlaces([0.1 + 0.2, 0.3])).toEqual([1, 1]);
  });
});
