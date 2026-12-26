import { textProblems } from '@shared/i18n/text-problems';
import { describe, expect, it } from 'vitest';
import { EN } from './en';
import { LV } from './lv';
import { RU } from './ru';

describe('the texts of the notifications (S10.206)', () => {
  it.each([
    ['Latvian', LV],
    ['Russian', RU],
  ])('%s says everything the English does', (_, texts) => {
    expect(textProblems(EN, texts)).toEqual([]);
  });

  it('the count agrees with its word', () => {
    expect([1, 3, 7].map(RU.times)).toEqual(['1 раз', '3 раза', '7 раз']);
    expect([3, 11, 21].map(LV.times)).toEqual([
      '3 reizes',
      '11 reižu',
      '21 reizi',
    ]);
    expect(RU.unreadCount(1)).toBe('1 непрочитанное');
    expect(LV.unreadCount(12)).toBe('12 nelasītu');
  });
});
