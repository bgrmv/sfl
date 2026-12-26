import { describe, expect, it } from 'vitest';
import { textProblems } from '../text-problems';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the texts around every page', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it('the number of unread notifications agrees with its word', () => {
    expect(RU.bell.unread(1)).toBe('Уведомления, 1 непрочитанное');
    expect(RU.bell.unread(12)).toBe('Уведомления, 12 непрочитанных');
    expect(LV.bell.unread(1)).toBe('Paziņojumi, 1 nelasīts');
    expect(LV.bell.unread(12)).toBe('Paziņojumi, 12 nelasītu');
    expect(LV.bell.unread(3)).toBe('Paziņojumi, 3 nelasīti');
  });
});
