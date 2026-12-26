import { afterEach, describe, expect, it, vi } from 'vitest';
import { language, pickLanguage, showLanguage } from './language';
import { defineTexts, loadTexts } from './texts';
import { byName, numberText, percentText, plural } from './words';

afterEach(() => showLanguage('en'));

describe('the language of the site (S10.202)', () => {
  it('the choice of the person wins over the browser', () => {
    expect(pickLanguage('lv', ['ru-RU', 'en'])).toBe('lv');
  });

  it('the browser: its first language that the site has', () => {
    expect(pickLanguage(null, ['ru-RU', 'en'])).toBe('ru');
    expect(pickLanguage(null, ['de', 'LV-lv', 'en'])).toBe('lv');
  });

  it('English when the browser speaks none of the three', () => {
    expect(pickLanguage(null, ['de-DE', 'lt'])).toBe('en');
    expect(pickLanguage(null, [])).toBe('en');
  });
});

describe('plural forms', () => {
  const ru = (n: number) =>
    plural('ru', n, {
      one: 'матч',
      few: 'матча',
      many: 'матчей',
      other: 'матча',
    });
  const lv = (n: number) =>
    plural('lv', n, { zero: 'spēļu', one: 'spēle', other: 'spēles' });

  it('Russian: 1 матч, 2 матча, 5 матчей, 11 матчей, 21 матч, 1,5 матча', () => {
    expect([1, 2, 5, 11, 21, 1.5, 0].map(ru)).toEqual([
      'матч',
      'матча',
      'матчей',
      'матчей',
      'матч',
      'матча',
      'матчей',
    ]);
  });

  it('Latvian has a form of its own for zero and for 10 to 20', () => {
    expect([0, 1, 2, 10, 11, 21, 1.5].map(lv)).toEqual([
      'spēļu',
      'spēle',
      'spēles',
      'spēļu',
      'spēļu',
      'spēle',
      'spēles',
    ]);
  });

  it('English: 1 game, 0 and 2 games', () => {
    const en = (n: number) => plural('en', n, { one: 'game', other: 'games' });
    expect([0, 1, 2].map(en)).toEqual(['games', 'game', 'games']);
  });
});

describe('numbers and the order of names follow the language', () => {
  it('a fraction and a percent', () => {
    expect(numberText(2.5)).toBe('2.5');
    expect(percentText(0.7)).toBe('70%');
    showLanguage('ru');
    expect(numberText(2.5)).toBe('2,5');
    expect(percentText(0.7)).toMatch(/^70\s%$/);
  });

  it('Latvian letters stand in the Latvian alphabet, not after Z', () => {
    showLanguage('lv');
    expect(['Zane', 'Čaks', 'Dace', 'Cēsis', 'Ādams'].sort(byName)).toEqual([
      'Ādams',
      'Cēsis',
      'Čaks',
      'Dace',
      'Zane',
    ]);
  });

  it('Russian: Ё stands beside Е', () => {
    showLanguage('ru');
    expect(['Жук', 'Ёлкин', 'Егоров'].sort(byName)).toEqual([
      'Егоров',
      'Ёлкин',
      'Жук',
    ]);
  });
});

describe('texts of a part of the site', () => {
  const part = () => {
    const ru = vi.fn(() => Promise.resolve({ hello: 'Привет' }));
    const lv = vi.fn(() => Promise.resolve({ hello: 'Sveiki' }));
    return { ru, lv, texts: defineTexts({ hello: 'Hello' }, { lv, ru }) };
  };

  it('loads only the language that is read, and once', async () => {
    const { ru, lv, texts } = part();
    expect(texts().hello).toBe('Hello');
    await Promise.all([loadTexts('ru'), loadTexts('ru')]);
    showLanguage('ru');
    expect(texts().hello).toBe('Привет');
    expect(ru).toHaveBeenCalledTimes(1);
    expect(lv).not.toHaveBeenCalled();
  });

  it('a part that comes after the choice asks for its texts itself', async () => {
    showLanguage('ru');
    const { ru, texts } = part();
    expect(texts().hello).toBe('Hello');
    await vi.waitFor(() => expect(texts().hello).toBe('Привет'));
    expect(ru).toHaveBeenCalledTimes(1);
  });

  it('a failed load is tried again', async () => {
    const { ru, texts } = part();
    ru.mockRejectedValueOnce(new Error('offline'));
    await expect(texts.load('ru')).rejects.toThrow('offline');
    await texts.load('ru');
    showLanguage('ru');
    expect(texts().hello).toBe('Привет');
    expect(language()).toBe('ru');
  });
});
