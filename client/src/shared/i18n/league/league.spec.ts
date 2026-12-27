import { describe, expect, it } from 'vitest';
import { textProblems } from '@shared/i18n/text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the words of the league (S10.204)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it('a number agrees with its word', () => {
    expect([1, 3, 11, 21].map(RU.goals)).toEqual([
      '1 гол',
      '3 гола',
      '11 голов',
      '21 гол',
    ]);
    // «Vārti» has the plural only (GLOSSARY)
    expect([1, 3, 11, 21].map(LV.goals)).toEqual([
      '1 vārti',
      '3 vārti',
      '11 vārtu',
      '21 vārti',
    ]);
    expect([1, 3, 11].map(LV.games)).toEqual([
      '1 spēle',
      '3 spēles',
      '11 spēļu',
    ]);
    expect(EN.games(1)).toBe('1 game');
  });
});
