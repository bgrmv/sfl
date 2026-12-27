import type { CaptainSide, SystemDuel } from '@sfl/schemas';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAME_TEXTS } from '../i18n';

export interface DuelRow {
  label: string;
  a: string;
  b: string;
  /** Whose value is better; `null`: equal, unknown or not a number to compare. */
  lead: 'a' | 'b' | null;
}

const UNKNOWN = '—';

/** The table of the duel (S10.149): a captain without published games is a dash, not 0. */
export function duelRows({ a, b }: Pick<SystemDuel, 'a' | 'b'>): DuelRow[] {
  const num = (
    label: string,
    pick: (side: CaptainSide) => number | null,
    unit = '',
  ): DuelRow => {
    const x = a && pick(a);
    const y = b && pick(b);
    const text = (n: number | null) => (n === null ? UNKNOWN : `${n}${unit}`);
    return {
      label,
      a: text(x),
      b: text(y),
      lead: x === null || y === null || x === y ? null : x > y ? 'a' : 'b',
    };
  };
  const words = (
    label: string,
    pick: (side: CaptainSide) => string,
  ): DuelRow => ({
    label,
    a: (a && pick(a)) || UNKNOWN,
    b: (b && pick(b)) || UNKNOWN,
    lead: null,
  });
  // Without a game as captain there is no rate and no record to compare
  const led = (pick: (side: CaptainSide) => number) => (side: CaptainSide) =>
    side.captainGames ? pick(side) : null;
  const { duel } = GAME_TEXTS();
  const outcomes: Partial<Record<string, { letter: string }>> =
    LEAGUE_TEXTS().outcomes;
  // An injury and an unknown outcome are the same sign in every language
  const letterOf = (outcome: string) => outcomes[outcome]?.letter ?? outcome;
  return [
    num(duel.points, s => s.points),
    num(
      duel.captainPoints,
      led(s => s.captainPoints),
    ),
    num(duel.captainGames, s => s.captainGames),
    num(
      duel.winRate,
      led(s => s.rate),
      '%',
    ),
    words(duel.record, s =>
      s.captainGames ? `${s.won} · ${s.draws} · ${s.lost}` : '',
    ),
    words(duel.form, s => s.form.map(o => letterOf(o)).join('')),
    num(duel.streak, s => s.winStreak),
  ];
}

/** Разница капитанов in words; empty while one of them has not led a team. */
export function differenceText(
  difference: number | null,
  aName: string,
  bName: string,
): string {
  if (difference === null) return '';
  const { duel } = GAME_TEXTS();
  if (difference === 0) return duel.level;
  return duel.leads(difference > 0 ? aName : bName, Math.abs(difference));
}
