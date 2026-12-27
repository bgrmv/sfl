import { describe, expect, it } from 'vitest';
import { textProblems } from '@shared/i18n/text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the texts of Home (S10.204)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it('the first Saturday of a season is one in Latvian too', () => {
    expect(LV.season.title('S26/27', 1, 52)).toContain('aizvadīta 1 no 52');
    expect(LV.season.title('S26/27', 5, 52)).toContain('aizvadītas 5 no 52');
  });
});
