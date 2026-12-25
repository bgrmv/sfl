/**
 * The closing of a season (GLOSSARY.md: «Закрытие сезона», S10.140): when a season is over, the
 * list of tasks to do then, and the results that are kept. The list is data: a new task is a row
 * of `CLOSING_TASKS` with its key in `SEASON_CLOSE_TASK_KEYS`.
 */
import type { SeasonCloseTaskKey, UnfinishedProblem } from '@sfl/schemas';

import {
  captainsTournament,
  tournamentSetup,
  type CaptainStanding,
  type TournamentGame,
} from './captains-tournament.js';
import {
  seasonOf,
  saturdaysOfSeason,
  weeksInSeason,
} from './season-calendar.js';
import { sharedPlaces } from './places.js';

const startOfUtcDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** A game of the season as the closing sees it. */
export interface SeasonGameState {
  number: number;
  status: string;
  /** Both captains are known. */
  captains: boolean;
  score: boolean;
  /** Both teams have players. */
  squads: boolean;
}

/** The day of the last game: the last Saturday before the next season. */
export function lastSaturdayOfSeason(season: number): Date {
  return saturdaysOfSeason(season).at(-1)!;
}

/**
 * Why the season is over: its last game is saved on the last Saturday (a skipped week too), or
 * that Saturday has passed. `null` while it goes on.
 */
export function seasonEnded(
  season: number,
  games: readonly Pick<SeasonGameState, 'number' | 'status'>[],
  today: Date,
): 'last-game' | 'calendar' | null {
  const day = startOfUtcDay(today);
  const last = lastSaturdayOfSeason(season).getTime();
  if (day > last) return 'calendar';
  if (day < last) return null;
  const number = weeksInSeason(season);
  return games.some(g => g.number === number && g.status !== 'new')
    ? 'last-game'
    : null;
}

/** The season to close now: the one of today if it is over, else the one before. */
export function lastEndedSeason(
  gamesOfCurrent: readonly Pick<SeasonGameState, 'number' | 'status'>[],
  today: Date,
): number {
  const current = seasonOf(today);
  return seasonEnded(current, gamesOfCurrent, today) ? current : current - 1;
}

export interface UnfinishedGame {
  number: number;
  problem: UnfinishedProblem;
}

/** What is wrong with a saved game; a skipped week has nothing to fill. */
function problemOf(game: SeasonGameState): UnfinishedProblem | null {
  if (game.status === 'skipped') return null;
  if (game.status !== 'published') return 'not-published';
  if (!game.captains) return 'captains';
  if (!game.score) return 'score';
  return game.squads ? null : 'squads';
}

/** The Saturdays of the season without a finished game, by number; those still ahead are not. */
export function unfinishedGames(
  season: number,
  games: readonly SeasonGameState[],
  today: Date,
): UnfinishedGame[] {
  const byNumber = new Map(games.map(g => [g.number, g]));
  const day = startOfUtcDay(today);
  return saturdaysOfSeason(season).flatMap((saturday, i) => {
    const number = i + 1;
    const game = byNumber.get(number);
    if (!game)
      return saturday.getTime() < day
        ? [{ number, problem: 'missing' as const }]
        : [];
    const problem = problemOf(game);
    return problem ? [{ number, problem }] : [];
  });
}

/** What is kept of a task: it was run, or marked as not needed. */
export interface ClosingRecord {
  skipped: boolean;
  /** The fingerprint of the data its result was made of. */
  stamp?: string | null;
}

export interface ClosingFacts {
  season: number;
  today: Date;
  /** How many games are not finished. */
  unfinished: number;
  /** The fingerprints of the data now, for the tasks that keep a result. */
  stamps: Partial<Record<SeasonCloseTaskKey, string>>;
  records: Partial<Record<SeasonCloseTaskKey, ClosingRecord>>;
}

export interface ClosingTaskRule {
  key: SeasonCloseTaskKey;
  title: string;
  text: string;
  done(facts: ClosingFacts): boolean;
}

/** The task was run and the data has not changed since. */
const resultHolds = (key: SeasonCloseTaskKey) => (facts: ClosingFacts) => {
  const record = facts.records[key];
  return !!record && !record.skipped && record.stamp === facts.stamps[key];
};
const wasRun = (key: SeasonCloseTaskKey) => (facts: ClosingFacts) =>
  facts.records[key]?.skipped === false;

/** The list of the closing, in the order the tasks are done. */
export const CLOSING_TASKS: readonly ClosingTaskRule[] = [
  {
    key: 'games',
    title: 'Finish every game',
    text: 'Every Saturday has a published game with captains, a score and squads, or is marked as skipped.',
    done: facts => facts.unfinished === 0,
  },
  {
    key: 'tournament',
    title: 'Record the captains tournament',
    text: 'Keeps the champion, the final table and the list of entrants.',
    done: resultHolds('tournament'),
  },
  {
    key: 'statistics',
    title: 'Record the statistics',
    text: 'Calculates the season again from its published games and keeps the results: the best players of each scoring system and the MVP of the season.',
    done: resultHolds('statistics'),
  },
  {
    key: 'next-season',
    title: 'Start the next season',
    text: 'The admin area works in the next season for everybody. It happens by itself on the first Saturday of that season.',
    done: facts =>
      seasonOf(facts.today) > facts.season || wasRun('next-season')(facts),
  },
  {
    key: 'forecast',
    title: 'Check the scale of the forecast',
    text: 'Done outside the site: "pnpm forecast:calibrate" on a fresh copy of the data. Mark it when the scale is checked.',
    done: wasRun('forecast'),
  },
];

/** The tasks with their state; `stale`: there is a result, but the data has changed since. */
export function closingTasks(facts: ClosingFacts) {
  return CLOSING_TASKS.map(({ key, title, text, done }) => {
    const record = facts.records[key];
    const isDone = done(facts);
    return {
      key,
      title,
      text,
      state: isDone
        ? ('done' as const)
        : record?.skipped
          ? ('skipped' as const)
          : ('open' as const),
      stale: !isDone && !!record && !record.skipped,
    };
  });
}

/** The season the admin area works in; `closed`: the seasons whose next one was started early. */
export function workingSeason(started: readonly number[], today: Date): number {
  return Math.max(seasonOf(today), ...started.map(season => season + 1));
}

/** The numbers of a player in the season, as they are kept. */
export interface SeasonResultRow {
  playerId: string;
  games: number;
  goals: number;
  ancient: number;
  /** `null`: no game of the positional system in the season. */
  positional: number | null;
  mvp: number;
}

export interface SeasonResults {
  /** By points of the ancient system, then goals: the order of the page Statistics. */
  players: SeasonResultRow[];
  leaders: { ancient: string[]; positional: string[] };
  mvp: string[];
}

/** The first place of the ranking: everybody with the most points (S10.177). */
function best(
  rows: readonly SeasonResultRow[],
  points: (row: SeasonResultRow) => number | null,
): string[] {
  const ranked = rows
    .flatMap(row => {
      const value = points(row);
      return value === null ? [] : [{ row, value }];
    })
    .sort((a, b) => b.value - a.value || b.row.goals - a.row.goals);
  const places = sharedPlaces(ranked.map(r => r.value));
  return ranked
    .filter((_, i) => places[i] === 1)
    .map(r => r.row.playerId);
}

/** The results of a season (GLOSSARY.md: «Итоги сезона», «MVP сезона»). */
export function seasonResults(rows: readonly SeasonResultRow[]): SeasonResults {
  const players = [...rows].sort(
    (a, b) =>
      b.ancient - a.ancient ||
      b.goals - a.goals ||
      a.playerId.localeCompare(b.playerId),
  );
  const most = Math.max(0, ...players.map(p => p.mvp));
  return {
    players,
    leaders: {
      ancient: best(players, p => p.ancient),
      positional: best(players, p => p.positional),
    },
    mvp: most ? players.filter(p => p.mvp === most).map(p => p.playerId) : [],
  };
}

export interface TournamentResult {
  /** The marked entrants; empty when the season counts by the captains of its games. */
  entrants: string[];
  champion: string | null;
  standings: CaptainStanding[];
}

/** The captains tournament of a season as it is kept: the champion and the final table. */
export function tournamentResult(
  games: readonly TournamentGame[],
  entrants: readonly string[],
): TournamentResult {
  const setup = tournamentSetup({ games, entrants });
  const { champion, standings } = captainsTournament(setup.games, setup.pool, {
    regularGames: setup.regularGames,
  });
  return { entrants: [...entrants], champion, standings };
}
