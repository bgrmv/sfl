import { describe, expect, it } from 'vitest';
import { hatch, HATCH } from './hatch';

const stripes = (image: string) =>
  [...image.matchAll(/red calc\(([\d.]+)%[^,]*, red ([\d.]+)%/g)].map(
    ([, from, to]) => Number(to) - Number(from),
  );

describe('the colour that breaks into stripes (S15.31)', () => {
  it('is whole in the corner of the team, then each stripe is thinner than the one before', () => {
    const image = hatch('red', 0);
    expect(image).toMatch(/^linear-gradient\(35deg, red \d+%, transparent/);
    const widths = stripes(image);
    expect(widths).toHaveLength(HATCH.photo.stripes);
    expect(widths).toEqual([...widths].sort((a, b) => b - a));
    expect(widths.at(-1)).toBeLessThan(1);
    expect(image).toMatch(/transparent calc\([\d.]+% \+ 0\.6px\)\)$/);
  });

  it('goes from the other corner for the second team', () => {
    expect(hatch('red', 1)).toMatch(/^linear-gradient\(-35deg/);
  });
});
