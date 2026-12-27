import { describe, expect, it } from 'vitest';
import { textProblems } from '@shared/i18n/text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the captains of the next Saturday (S10.204)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });
});
