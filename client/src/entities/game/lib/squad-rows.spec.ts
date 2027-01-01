import { afterEach, describe, expect, it } from 'vitest';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { squadRows } from './squad-rows';

const numbers = {
  points: {
    expected: [12.5, 9] as [number, number],
    real: [3, 4] as [number, number],
  },
  squads: {
    goals: [6.1, 6.1] as [number, number],
    conceded: [5.2, 4.9] as [number, number],
    plusMinus: [0.3, -0.25] as [number, number],
    balance: [0, 0.1] as [number, number],
  },
};

describe('squadRows: the squads before the game (S10.237)', () => {
  afterEach(() => showLanguage('en'));

  it('the better squad leads and the gap is named; alike has neither', () => {
    expect(
      squadRows(numbers).map(r => [r.key, r.a, r.b, r.lead, r.gap]),
    ).toEqual([
      ['points', '12.5', '9.0', 'a', '3.5'],
      ['goals', '6.1', '6.1', null, ''],
      // Fewer conceded is better
      ['conceded', '5.20', '4.90', 'b', '0.30'],
      ['plusMinus', '+0.30', '-0.25', 'a', '0.55'],
      ['balance', '0.00', '+0.10', 'b', '0.10'],
    ]);
  });

  it('the numbers are written as the language does', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    expect(squadRows(numbers)[0]).toMatchObject({
      label: 'Ожидаемые очки',
      a: '12,5',
    });
  });

  it('a forecast stored before S10.236 has nothing to compare', () => {
    expect(squadRows({})).toEqual([]);
    expect(squadRows({ points: numbers.points })).toEqual([]);
  });
});
