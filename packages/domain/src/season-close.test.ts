import { describe, expect, it } from 'vitest';
import {
  closingTasks,
  lastEndedSeason,
  lastSaturdayOfSeason,
  seasonEnded,
  seasonResults,
  tournamentResult,
  unfinishedGames,
  workingSeason,
  type ClosingFacts,
  type SeasonGameState,
} from './season-close.js';
import { weeksInSeason } from './season-calendar.js';

const day = (iso: string) => new Date(`${iso}T15:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

const game = (
  number: number,
  overrides: Partial<SeasonGameState> = {},
): SeasonGameState => ({
  number,
  status: 'published',
  captains: true,
  score: true,
  squads: true,
  ...overrides,
});
const fullSeason = (season: number) =>
  Array.from({ length: weeksInSeason(season) }, (_, i) => game(i + 1));

describe('the last Saturday of a season (S10.140)', () => {
  it('is the last one before the first Saturday from 1 December', () => {
    expect(iso(lastSaturdayOfSeason(2026))).toBe('2026-11-28');
    expect(iso(lastSaturdayOfSeason(2027))).toBe('2027-11-27');
    // 1 December 2018 is a Saturday: it opens the next season
    expect(iso(lastSaturdayOfSeason(2018))).toBe('2018-11-24');
    expect(iso(lastSaturdayOfSeason(2024))).toBe('2024-11-30');
  });
});

describe('seasonEnded', () => {
  it('goes on until the last Saturday', () => {
    expect(seasonEnded(2026, fullSeason(2026), day('2026-11-27'))).toBeNull();
  });

  it('ends on the last Saturday once its game is saved, a skipped week too', () => {
    const on = day('2026-11-28');
    expect(seasonEnded(2026, [game(51)], on)).toBeNull();
    expect(seasonEnded(2026, [game(52, { status: 'new' })], on)).toBeNull();
    expect(seasonEnded(2026, [game(52, { status: 'draft' })], on)).toBe(
      'last-game',
    );
    expect(seasonEnded(2026, [game(52, { status: 'skipped' })], on)).toBe(
      'last-game',
    );
  });

  it('ends by the calendar the day after, without the game too', () => {
    expect(seasonEnded(2026, [], day('2026-11-29'))).toBe('calendar');
    expect(seasonEnded(2026, [], day('2027-03-01'))).toBe('calendar');
  });
});

describe('lastEndedSeason: the season to close', () => {
  it('is the season before while the current one goes on', () => {
    expect(lastEndedSeason([], day('2026-12-25'))).toBe(2026);
    expect(lastEndedSeason([], day('2026-11-28'))).toBe(2025);
  });

  it('is the current one from its last game on', () => {
    expect(lastEndedSeason([game(52)], day('2026-11-28'))).toBe(2026);
    expect(lastEndedSeason([], day('2026-11-30'))).toBe(2026);
  });
});

describe('unfinishedGames', () => {
  it('nothing is left in a season of published and skipped games', () => {
    const games = fullSeason(2026);
    games[4] = game(5, {
      status: 'skipped',
      captains: false,
      score: false,
      squads: false,
    });
    expect(unfinishedGames(2026, games, day('2026-12-25'))).toEqual([]);
  });

  it('says what is wrong with each game, by number', () => {
    const games = fullSeason(2026).filter(g => g.number !== 3);
    const set = (n: number, o: Partial<SeasonGameState>) =>
      Object.assign(
        games.find(g => g.number === n)!,
        o,
      );
    set(10, { status: 'review' });
    set(11, { captains: false });
    set(12, { score: false });
    set(13, { squads: false });
    expect(unfinishedGames(2026, games, day('2026-12-25'))).toEqual([
      { number: 3, problem: 'missing' },
      { number: 10, problem: 'not-published' },
      { number: 11, problem: 'captains' },
      { number: 12, problem: 'score' },
      { number: 13, problem: 'squads' },
    ]);
  });

  it('a Saturday still ahead is not missing', () => {
    expect(unfinishedGames(2027, [game(1)], day('2026-12-12'))).toEqual([]);
    expect(
      unfinishedGames(2027, [game(1)], day('2026-12-13')).map(g => g.number),
    ).toEqual([2]);
  });
});

describe('closingTasks: the list as data', () => {
  const facts = (o: Partial<ClosingFacts> = {}): ClosingFacts => ({
    season: 2026,
    today: day('2026-11-29'),
    unfinished: 0,
    stamps: { tournament: 't1', statistics: 's1' },
    records: {},
    ...o,
  });
  const states = (o: Partial<ClosingFacts> = {}) =>
    Object.fromEntries(closingTasks(facts(o)).map(t => [t.key, t.state]));

  it('has the five tasks in the order they are done, each with a name', () => {
    const tasks = closingTasks(facts());
    expect(tasks.map(t => t.key)).toEqual([
      'games',
      'tournament',
      'statistics',
      'next-season',
      'forecast',
    ]);
    expect(tasks.every(t => t.title && t.text)).toBe(true);
  });

  it('the games are checked, the rest waits to be run', () => {
    expect(states()).toEqual({
      games: 'done',
      tournament: 'open',
      statistics: 'open',
      'next-season': 'open',
      forecast: 'open',
    });
    expect(states({ unfinished: 2 })['games']).toBe('open');
  });

  it('a result counts while the games it was made of are the same', () => {
    const records = {
      tournament: { skipped: false, stamp: 't1' },
      statistics: { skipped: false, stamp: 'old' },
    };
    const tasks = closingTasks(facts({ records }));
    expect(tasks.find(t => t.key === 'tournament')).toMatchObject({
      state: 'done',
      stale: false,
    });
    expect(tasks.find(t => t.key === 'statistics')).toMatchObject({
      state: 'open',
      stale: true,
    });
  });

  it('a task not needed is skipped; the games turn done when nothing is left', () => {
    const records = {
      games: { skipped: true },
      tournament: { skipped: true },
    };
    expect(states({ unfinished: 1, records })).toMatchObject({
      games: 'skipped',
      tournament: 'skipped',
    });
    expect(states({ records })['games']).toBe('done');
  });

  it('the next season works by itself once it has begun', () => {
    expect(states({ today: day('2026-12-05') })['next-season']).toBe('done');
    expect(
      states({ records: { 'next-season': { skipped: false } } })['next-season'],
    ).toBe('done');
  });
});

describe('workingSeason', () => {
  it('is the season of today, or the next one when a closing started it', () => {
    expect(workingSeason([], day('2026-11-30'))).toBe(2026);
    expect(workingSeason([2026], day('2026-11-30'))).toBe(2027);
    expect(workingSeason([2020], day('2026-12-25'))).toBe(2027);
  });
});

describe('seasonResults', () => {
  const row = (
    playerId: string,
    ancient: number,
    goals: number,
    mvp = 0,
    positional: number | null = null,
  ) => ({ playerId, games: 3, goals, ancient, positional, mvp });

  it('the best by points: equal points share the place, the goals only order them (S10.177)', () => {
    const { players, leaders } = seasonResults([
      row('a', 5, 1),
      row('b', 9, 4),
      row('c', 9, 4),
      row('d', 9, 2),
    ]);
    expect(players.map(p => p.playerId)).toEqual(['b', 'c', 'd', 'a']);
    expect(leaders).toEqual({ ancient: ['b', 'c', 'd'], positional: [] });
  });

  it('each system has its own best; a season without the new one has none', () => {
    expect(
      seasonResults([row('a', 9, 1, 0, -2), row('b', 1, 0, 0, 7.5)]).leaders,
    ).toEqual({ ancient: ['a'], positional: ['b'] });
  });

  it('the MVP of the season has the most MVPs of games; equal share it, none without MVPs', () => {
    expect(
      seasonResults([row('a', 1, 0, 2), row('b', 9, 0, 2), row('c', 3, 0, 1)])
        .mvp,
    ).toEqual(['b', 'a']);
    expect(seasonResults([row('a', 1, 0)]).mvp).toEqual([]);
    expect(seasonResults([])).toEqual({
      players: [],
      leaders: { ancient: [], positional: [] },
      mvp: [],
    });
  });
});

describe('tournamentResult', () => {
  const duel = (
    number: number,
    a: string,
    b: string,
    x: number,
    y: number,
  ) => ({
    number,
    first: a,
    second: b,
    scoreFirst: x,
    scoreSecond: y,
  });

  it('two entrants: the winner of the series, a game with a stranger does not count', () => {
    const games = Array.from({ length: 45 }, (_, i) =>
      duel(i + 1, 'a', 'b', i < 30 ? 2 : 0, 1),
    );
    const result = tournamentResult(
      [...games, duel(46, 'a', 'x', 0, 5)],
      ['b', 'a'],
    );
    expect(result.champion).toBe('a');
    expect(result.entrants).toEqual(['b', 'a']);
    expect(result.standings.map(s => [s.id, s.w, s.l])).toEqual([
      ['a', 30, 15],
      ['b', 15, 30],
    ]);
  });

  it('a tournament that was not finished has a table and no champion', () => {
    const result = tournamentResult([duel(1, 'a', 'b', 2, 1)], ['a', 'b', 'c']);
    expect(result.champion).toBeNull();
    expect(result.standings).toHaveLength(3);
  });
});
