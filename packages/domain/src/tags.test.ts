// Tags (S14.1, GLOSSARY: Tag): one form of a name, a list pasted from a chat, the check
// against the tags the league has.
import { describe, expect, it } from 'vitest';

import {
  matchTags,
  normalizeTagLabel,
  parseTagList,
  TAG_LABEL_MAX,
  tagSlug,
} from './tags.js';

describe('normalizeTagLabel', () => {
  it.each([
    ['#lastGameOfTheSeason', 'lastGameOfTheSeason'],
    ['Last game of the season', 'lastGameOfTheSeason'],
    ['last-game_of the  season', 'lastGameOfTheSeason'],
    ['HAT TRICK', 'hatTrick'],
    ['Comeback', 'comeback'],
    ['MVP', 'MVP'],
    ["captain's goal", 'captainsGoal'],
    ['  #Rain. ', 'rain'],
    ['7 goals', '7Goals'],
    ['café', 'cafe'],
  ])('%s becomes %s', (raw, label) => {
    expect(normalizeTagLabel(raw)).toBe(label);
  });

  it.each([
    ['a word that is not English', 'камбэк'],
    ['nothing', ' # '],
    ['one letter', 'a'],
    ['digits only', '2026'],
    ['an emoji', '🔥'],
    ['a name over the limit', 'x'.repeat(TAG_LABEL_MAX + 1)],
  ])('refuses %s', (_why, raw) => {
    expect(normalizeTagLabel(raw)).toBeNull();
  });

  it('the slug has no case: two spellings are one tag', () => {
    expect(tagSlug('hatTrick')).toBe(tagSlug('HatTrick'));
  });
});

describe('parseTagList', () => {
  it('commas, semicolons and new lines divide; repeats go once', () => {
    expect(parseTagList('comeback, hat trick; rain\nComeback')).toEqual({
      labels: ['comeback', 'hatTrick', 'rain'],
      rejected: [],
    });
  });

  it('hashtags in a row without commas', () => {
    expect(parseTagList('#comeback #hatTrick #rain').labels).toEqual([
      'comeback',
      'hatTrick',
      'rain',
    ]);
  });

  it('a list of a chat: numbers, bullets, quotes and code marks are dropped', () => {
    expect(
      parseTagList('1. `comeback`\n2) "hat trick"\n- **rain**\n* late winner')
        .labels,
    ).toEqual(['comeback', 'hatTrick', 'rain', 'lateWinner']);
  });

  it('what is not a tag is told, not lost', () => {
    expect(parseTagList('rain, камбэк')).toEqual({
      labels: ['rain'],
      rejected: ['камбэк'],
    });
  });

  it('an empty text gives nothing', () => {
    expect(parseTagList(' \n , ')).toEqual({ labels: [], rejected: [] });
  });
});

describe('matchTags', () => {
  const known = [
    { label: 'comeback', aliases: ['turnaround'] },
    { label: 'lastGameOfTheSeason', aliases: [] },
    { label: 'hatTrick', aliases: [] },
    { label: 'goals5', aliases: [] },
    { label: 'rain', aliases: [] },
  ];
  const kinds = (labels: string[]) =>
    matchTags(labels, known).map(m => [m.label, m.kind, m.known?.label]);

  it('the same name in any case, and an alias, are the known tag', () => {
    expect(kinds(['ComeBack', 'turnaround'])).toEqual([
      ['ComeBack', 'existing', 'comeback'],
      ['turnaround', 'existing', 'comeback'],
    ]);
  });

  it('a slip, a plural and a dropped article look like the known tag', () => {
    expect(kinds(['comebacks', 'hatTrik', 'lastGameOfSeason'])).toEqual([
      ['comebacks', 'similar', 'comeback'],
      ['hatTrik', 'similar', 'hatTrick'],
      ['lastGameOfSeason', 'similar', 'lastGameOfTheSeason'],
    ]);
  });

  it('short words and other numbers are not similar', () => {
    expect(kinds(['ruin', 'goals6'])).toEqual([
      ['ruin', 'new', undefined],
      ['goals6', 'new', undefined],
    ]);
  });
});
