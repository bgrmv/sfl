import type { TagDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { countOf, shownTags, tagSize } from './tag-map';

const tag = (
  label: string,
  counts: Partial<TagDTO['counts']> = {},
  aliases: string[] = [],
): TagDTO => ({
  id: label,
  label,
  slug: label.toLowerCase(),
  aliases,
  description: '',
  counts: { games: 0, players: 0, media: 0, ...counts },
});

describe('the map of tags', () => {
  const rain = tag('rain', { games: 4, media: 6 });
  const comeback = tag('comeback', { games: 1 }, ['turnaround']);
  const founder = tag('founder', { players: 3 });
  const tags = [rain, comeback, founder, tag('unused')];
  const names = (query: string, by: Parameters<typeof shownTags>[2] = 'All') =>
    shownTags(tags, query, by).map(t => t.label);

  it('goes by the alphabet, without the tags nobody uses', () => {
    expect(names('')).toEqual(['comeback', 'founder', 'rain']);
  });

  it('finds by a name or an alias, whatever the case, the hash and the spaces', () => {
    expect(names('#Come Back')).toEqual(['comeback']);
    expect(names('TURN')).toEqual(['comeback']);
    expect(names('nothing')).toEqual([]);
  });

  it('a kind keeps only the tags that have something of it', () => {
    expect(names('', 'Players')).toEqual(['founder']);
    expect(countOf(rain, 'All')).toBe(10);
    expect(countOf(rain, 'Photos')).toBe(6);
  });

  it('the size is the share of the largest count', () => {
    expect([1, 15, 35, 60, 100].map(n => tagSize(n, 100))).toEqual([
      1, 2, 3, 4, 4,
    ]);
    expect(tagSize(0, 0)).toBe(1);
  });
});
