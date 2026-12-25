import type { CaptainSide, SystemDuel } from '@sfl/schemas';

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
  return [
    num('Points', s => s.points),
    num(
      'Captain points',
      led(s => s.captainPoints),
    ),
    num('Games as captain', s => s.captainGames),
    num(
      'Win rate as captain',
      led(s => s.rate),
      '%',
    ),
    words('W · D · L', s =>
      s.captainGames ? `${s.won} · ${s.draws} · ${s.lost}` : '',
    ),
    words('Form', s => s.form.join('')),
    num('Best win streak', s => s.winStreak),
  ];
}

/** Разница капитанов in words; empty while one of them has not led a team. */
export function differenceText(
  difference: number | null,
  aName: string,
  bName: string,
): string {
  if (difference === null) return '';
  if (difference === 0) return 'Level on captain points over all time';
  const points = Math.abs(difference);
  return `${difference > 0 ? aName : bName} leads by ${points} captain ${points === 1 ? 'point' : 'points'} over all time`;
}
