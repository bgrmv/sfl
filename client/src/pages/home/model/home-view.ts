import {
  EnumGameStatus,
  gameCard,
  type GameCard,
  type IGameDTO,
} from '@entities/game';
import {
  outcomesOf,
  seasonMetadata,
  winRun,
  type PlayerLike,
  type RatingSystem,
} from '@entities/player';
import type { RibbonCell } from '@shared/ui/kit';
import { byName } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { HOME_TEXTS } from '../i18n';

/** The last game and the four before it, the newest first; drafts are not on Home. */
export function lastGames(
  games: readonly IGameDTO[],
  names: ReadonlyMap<string, string>,
  teamNames: ReadonlyMap<string, string> = names,
  count = 5,
): GameCard[] {
  return games
    .filter(g => g.status === EnumGameStatus.Published)
    .sort((a, b) => b.playedAt.getTime() - a.playedAt.getTime())
    .slice(0, count)
    .map(g => gameCard(g, names, teamNames));
}

export interface Run {
  id: string;
  name: string;
  no: number | null;
  /** Wins in a row that still go on. */
  wins: number;
}

/** One win is not a run. */
const RUN_FROM = 2;

export function winRuns(
  players: readonly PlayerLike[],
  key: string,
  system: RatingSystem,
  count = 5,
): Run[] {
  return players
    .flatMap(p => {
      const m = seasonMetadata(p, key);
      const wins = m ? winRun(outcomesOf(m, system).outcomes) : 0;
      return wins >= RUN_FROM
        ? [{ id: p.id, name: p.displayName, no: p.number ?? null, wins }]
        : [];
    })
    .sort((a, b) => b.wins - a.wins || byName(a.name, b.name))
    .slice(0, count);
}

export type StripMark =
  'yellow' | 'red' | 'draw' | 'waiting' | 'skipped' | 'next' | 'rest';

function markOf(cell: RibbonCell): StripMark {
  switch (cell.state) {
    case 'played':
      return cell.side === 0 ? 'yellow' : cell.side === 1 ? 'red' : 'draw';
    case 'skipped':
      return 'skipped';
    case 'next':
      return 'next';
    case 'future':
      return 'rest';
    default:
      return 'waiting';
  }
}

export interface SeasonStrip {
  played: number;
  total: number;
  cells: { number: number; mark: StripMark; title: string }[];
  legend: { mark: StripMark; text: string }[];
}

/** The season in one line (S10.199): a mark per Saturday, the colour is the team that won. */
export function seasonStrip(ribbon: readonly RibbonCell[]): SeasonStrip {
  const { marks } = HOME_TEXTS().season;
  const { game } = LEAGUE_TEXTS();
  const cells = ribbon.map(c => ({
    number: c.number,
    mark: markOf(c),
    title: [game(c.number), c.date, c.score].filter(Boolean).join(' · '),
  }));
  const count = (mark: StripMark) => cells.filter(c => c.mark === mark).length;
  return {
    played: ribbon.filter(c => c.state === 'played').length,
    total: ribbon.length,
    cells,
    legend: (Object.keys(marks) as (keyof typeof marks)[])
      .filter(mark => count(mark))
      .map(mark => ({
        mark,
        text: mark === 'next' ? marks[mark] : `${marks[mark]} ${count(mark)}`,
      })),
  };
}
