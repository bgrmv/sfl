import type { SystemForecast } from '@sfl/schemas';
import { numberText } from '@shared/i18n';
import { GAME_TEXTS } from '../i18n';

export interface SquadRow {
  key: 'points' | 'goals' | 'conceded' | 'plusMinus' | 'balance';
  label: string;
  a: string;
  b: string;
  /** Whose squad is ahead; `null`: both alike. */
  lead: 'a' | 'b' | null;
  /** By how much, without a sign; empty when alike. */
  gap: string;
}

/** What the page shows of a stored forecast beyond the percents, in the order of its teams. */
export type ForecastNumbers = Pick<SystemForecast, 'points' | 'squads'>;

/**
 * The squads before the game side by side (GLOSSARY: Сравнение составов, S10.237). Fewer goals
 * conceded is better, in every other row more is.
 */
export function squadRows({ points, squads }: ForecastNumbers): SquadRow[] {
  // A game stored before S10.236, or the first one of the league: nothing to compare
  if (!points || !squads) return [];
  const words = GAME_TEXTS().forecast.squads;
  const row = (
    key: SquadRow['key'],
    [a, b]: readonly [number, number],
    digits: number,
  ): SquadRow => {
    const signed = key === 'plusMinus' || key === 'balance';
    const text = (n: number, sign = signed) =>
      numberText(n, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
        signDisplay: sign ? 'exceptZero' : 'auto',
      });
    // Rounded like the numbers on the page: 0.1 + 0.2 is no gap of its own
    const gap = Number((a - b).toFixed(digits));
    const ahead = key === 'conceded' ? -gap : gap;
    return {
      key,
      label: words[key],
      a: text(a),
      b: text(b),
      lead: ahead === 0 ? null : ahead > 0 ? 'a' : 'b',
      gap: gap === 0 ? '' : text(Math.abs(gap), false),
    };
  };
  return [
    row('points', points.expected, 1),
    row('goals', squads.goals, 1),
    row('conceded', squads.conceded, 2),
    row('plusMinus', squads.plusMinus, 2),
    row('balance', squads.balance, 2),
  ];
}
