import type { PlayerSeasonGamesDTO } from '@sfl/schemas';
import {
  outcomesOf,
  ratingOf,
  winRun,
  type MetadataView,
  type RatingSystem,
} from '@entities/player';
import { numberText, percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { PLAYER_PAGE_TEXTS } from '../i18n';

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
  const said = LEAGUE_TEXTS().points(points);
  return others > 0 ? PLAYER_PAGE_TEXTS().figures.shared(said, others) : said;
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
  const t = PLAYER_PAGE_TEXTS().figures;
  const list = (...parts: (string | false)[]) =>
    parts.filter(Boolean).join(', ');
  return [
    rank
      ? {
          value: t.place(rank),
          label: t.placeName,
          note: placeNote(rows, rank, points),
        }
      : { value: numberText(points), label: t.points, note: t.unranked },
    {
      value: `${m.totalGoals} + ${m.totalAssists}`,
      label: t.scored,
      note: list(
        t.perGame(
          numberText(share(m.totalGoals + m.totalAssists), {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
        ),
        m.totalGoalsByHead > 0 && t.byHead(m.totalGoalsByHead),
      ),
    },
    {
      value: percentText(share(won)),
      label: t.won,
      note: list(t.of(won, games), run > 1 && t.inRow(run)),
    },
  ];
}
