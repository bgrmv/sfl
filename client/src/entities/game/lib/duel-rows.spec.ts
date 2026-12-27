import { loadTexts } from '@shared/i18n/texts';
import { showLanguage } from '@shared/i18n/language';
import type { CaptainSide } from '@sfl/schemas';
import { afterEach, describe, expect, it } from 'vitest';
import { differenceText, duelRows } from './duel-rows';

const side = (over: Partial<CaptainSide> = {}): CaptainSide => ({
  games: 10,
  points: 30,
  captainGames: 4,
  captainPoints: 12,
  won: 3,
  draws: 0,
  lost: 1,
  rate: 75,
  form: ['W', 'L', 'W'],
  winStreak: 2,
  ...over,
});
const row = (rows: ReturnType<typeof duelRows>, label: string) =>
  rows.find(r => r.label === label);

describe('duelRows (S10.149)', () => {
  it('marks the better value, a tie is nobody’s', () => {
    const rows = duelRows({ a: side(), b: side({ points: 31 }) });
    expect(row(rows, 'Points')).toEqual({
      label: 'Points',
      a: '30',
      b: '31',
      lead: 'b',
    });
    expect(row(rows, 'Captain points')?.lead).toBeNull();
    expect(row(rows, 'Win rate as captain')?.a).toBe('75%');
    expect(row(rows, 'W · D · L')?.a).toBe('3 · 0 · 1');
    expect(row(rows, 'Form')?.a).toBe('WLW');
  });

  it('a captain without published games is a dash in every row, not 0 points and 0 games', () => {
    const rows = duelRows({ a: null, b: side() });
    expect(rows.map(r => r.a)).toEqual(rows.map(() => '—'));
    expect(rows.every(r => r.lead === null)).toBe(true);
  });

  it('who never led a team has no captain points and no rate', () => {
    const rows = duelRows({
      a: side({ captainGames: 0, captainPoints: 0, won: 0, lost: 0, rate: 0 }),
      b: side(),
    });
    expect(row(rows, 'Points')?.a).toBe('30');
    expect(row(rows, 'Games as captain')?.a).toBe('0');
    for (const label of ['Captain points', 'Win rate as captain', 'W · D · L'])
      expect(row(rows, label)?.a, label).toBe('—');
  });
});

describe('differenceText', () => {
  it('names the leader', () => {
    expect(differenceText(4, 'Ann', 'Bob')).toBe(
      'Ann leads by 4 captain points over all time',
    );
    expect(differenceText(-1, 'Ann', 'Bob')).toBe(
      'Bob leads by 1 captain point over all time',
    );
    expect(differenceText(0, 'Ann', 'Bob')).toContain('Level');
    expect(differenceText(null, 'Ann', 'Bob')).toBe('');
  });
});

describe('the duel in Russian and Latvian (S10.210)', () => {
  afterEach(() => showLanguage('en'));

  it('the letters of the form are of the language, an injury keeps its sign', async () => {
    const form = ['W', 'L', 'D', 'I'] as CaptainSide['form'];
    const rows = () => duelRows({ a: side({ form }), b: side() });
    showLanguage('ru');
    await loadTexts('ru');
    expect(row(rows(), 'Форма')?.a).toBe('ВПНI');
    showLanguage('lv');
    await loadTexts('lv');
    expect(row(rows(), 'Forma')?.a).toBe('UZNI');
  });

  it('the difference agrees with the number', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    expect(differenceText(-3, 'Anna', 'Xan')).toContain(
      'Xan впереди на 3 очка',
    );
    expect(differenceText(21, 'Anna', 'Xan')).toContain('на 21 очко');
    showLanguage('lv');
    await loadTexts('lv');
    expect(differenceText(21, 'Anna', 'Xan')).toContain('punktu');
    expect(differenceText(11, 'Anna', 'Xan')).toContain('punktiem');
  });
});
