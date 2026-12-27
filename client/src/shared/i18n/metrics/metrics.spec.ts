import { describe, expect, it } from 'vitest';
import { textProblems } from '@shared/i18n/text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the names of the metrics (S10.204)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it('the rule of a system starts with its name, as everywhere', () => {
    for (const [texts, ancient, positional] of [
      [LV, 'Vecā sistēma', 'Jaunā sistēma'],
      [RU, 'Старая система', 'Новая система'],
    ] as const)
      for (const { bySystem } of Object.values(texts)) {
        if (!bySystem) continue;
        expect(bySystem.Ancient).toMatch(new RegExp(`^${ancient}: `));
        expect(bySystem.Positional).toMatch(new RegExp(`^${positional}: `));
      }
  });
});
