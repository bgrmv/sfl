import { describe, expect, it } from 'vitest';
import { textProblems } from '../text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('what the forms about a person say alike: sign-in, registration, profile (S10.205)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });
});
