import { describe, expect, it } from 'vitest';
import { seasonKeyOf, seasonLabel } from './season-label';

describe('season label', () => {
  it('names a season by both of its years and the career as All time', () => {
    expect(seasonLabel('2027')).toBe('S26/27');
    expect(seasonLabel('all')).toBe('All time');
  });
  it('turns the label back into the key', () => {
    expect(seasonKeyOf('S26/27')).toBe('2027');
    expect(seasonKeyOf('All time')).toBe('all');
  });
});
