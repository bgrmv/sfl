import type { PlayerSeasonGamesDTO } from '@sfl/schemas';
import {
  outcomesOf,
  ratingOf,
  type MetadataView,
  type RatingSystem,
} from '@entities/player';

export interface SaturdayGame {
  number: number;
  /** `null`: he did not play. */
  points: number | null;
  outcome: string | null;
}

/** Every game of the league in the season up to the last published one, his and the missed. */
export function saturdayGames(
  data: PlayerSeasonGamesDTO,
  system: RatingSystem,
): SaturdayGame[] {
  const byNumber = new Map(data.games.map(g => [g.number, g]));
  return Array.from({ length: data.lastNumber }, (_, i) => {
    const game = byNumber.get(i + 1);
    const own =
      system === 'Positional'
        ? (game?.positional ?? game?.ancient)
        : game?.ancient;
    return {
      number: i + 1,
      points: own?.totalPoints ?? null,
      outcome: own?.outcome ?? null,
    };
  });
}

/** Where a bar starts and how long it is, in percent; points below zero go under the line. */
export function barsOf(values: readonly (number | null)[]) {
  const points = values.map(v => v ?? 0);
  const top = Math.max(0, ...points);
  const bottom = Math.min(0, ...points);
  const range = top - bottom || 1;
  return points.map(v => ({
    from: ((Math.min(v, 0) - bottom) / range) * 100,
    size: (Math.abs(v) / range) * 100,
  }));
}

/** 1st, 2nd, 3rd, 4th, 11th. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? undefined : ['st', 'nd', 'rd'][(n % 10) - 1];
  return `${n}${end ?? 'th'}`;
}

interface Ranked {
  rank: number;
  pts: number;
}

export function placeNote(
  rows: readonly Ranked[],
  rank: number,
  points: number,
): string {
  const others = rows.filter(r => r.rank === rank).length - 1;
  return (
    `${points} ${points === 1 ? 'point' : 'points'}` +
    (others > 0 ? `, shared with ${others} more` : '')
  );
}

/** Wins in a row that still go on. */
export function winRun(outcomes: readonly string[]): number {
  const other = [...outcomes].reverse().findIndex(o => o !== 'W');
  return other === -1 ? outcomes.length : other;
}

export interface Figure {
  value: string;
  label: string;
  note: string;
}

/** The three numbers that say how he plays. */
export function figuresOf(
  m: MetadataView,
  system: RatingSystem,
  rank: number | null,
  rows: readonly Ranked[],
): Figure[] {
  const points = ratingOf(m, system).totalPoints;
  const { won, outcomes } = outcomesOf(m, system);
  const games = m.totalGames;
  const run = winRun(outcomes);
  const share = (part: number) => (games ? part / games : 0);
  return [
    rank
      ? {
          value: ordinal(rank),
          label: 'Place',
          note: placeNote(rows, rank, points),
        }
      : { value: String(points), label: 'Points', note: 'not in the ranking' },
    {
      value: `${m.totalGoals} + ${m.totalAssists}`,
      label: 'Goals and assists',
      note:
        `${share(m.totalGoals + m.totalAssists).toFixed(1)} a game` +
        (m.totalGoalsByHead ? `, ${m.totalGoalsByHead} by head` : ''),
    },
    {
      value: `${Math.round(share(won) * 100)}%`,
      label: 'Games won',
      note: `${won} of ${games}` + (run > 1 ? `, ${run} in a row` : ''),
    },
  ];
}
