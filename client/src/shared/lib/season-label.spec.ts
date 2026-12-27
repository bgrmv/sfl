import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seasonKeyOf, seasonLabel } from './season-label';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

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

describe('season label in Russian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('ru');
    await loadTexts('ru');
  });
  afterEach(() => showLanguage('en'));

  it('names the career in the language and reads any name of it back', () => {
    expect(seasonLabel('all')).toBe('Все сезоны');
    expect(seasonLabel('2027')).toBe('S26/27');
    expect(['Все сезоны', 'All time', 'S26/27'].map(seasonKeyOf)).toEqual([
      'all',
      'all',
      '2027',
    ]);
  });
});
