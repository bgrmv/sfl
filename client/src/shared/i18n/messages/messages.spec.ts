import { describe, expect, it } from 'vitest';
import { textProblems } from '../text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the errors and confirmations of every page (S10.206)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s has a text for every code the server can send', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s leaves no error in English', (_, texts) => {
    for (const part of ['codes', 'reasons'] as const)
      for (const [key, text] of Object.entries(texts[part]))
        expect(text, key).not.toBe((EN[part] as Record<string, string>)[key]);
  });

  it('the number of characters agrees with its word', () => {
    expect(RU.rules.too_short(2)).toBe('не меньше 2 символов');
    expect(RU.rules.too_long(1)).toBe('не больше 1 символа');
    expect(LV.rules.too_short(2)).toBe('vismaz 2 rakstzīmes');
    expect(LV.rules.too_long(60)).toBe('ne vairāk kā 60 rakstzīmju');
  });
});
