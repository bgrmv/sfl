import { describe, expect, it } from 'vitest';
import type { SelectFilterState } from '@shared/ui/kit';
import {
  byPositions,
  draftPool,
  draftStatChips,
  draftStatLine,
  matchesPosition,
  positionCounts,
} from './draft-pool';

const season = (goals: number, assists: number, pm: number, lr: number) => ({
  totalGames: 3,
  totalGoals: goals,
  totalAssists: assists,
  ancientRatingSystem: { plusMinus: pm, lastResult: lr, totalPoints: 0 },
  positionalRatingSystem: { plusMinus: -pm, lastResult: -lr, totalPoints: 0 },
});

const player = (
  id: string,
  displayName: string,
  m?: ReturnType<typeof season>,
) => ({
  id,
  displayName,
  metadata: m ? { bySeason: { '2026': m } } : undefined,
});

const PLAYERS = [
  player('a', 'Alex', season(4, 2, 5, 1)),
  player('b', 'Boris'),
  player('c', 'Chris', season(0, 1, -2, -1)),
];
const ACTIVITY = {
  active: new Set(['a', 'c']),
  recentCaptains: new Set(['c']),
};
const NO_HISTORY = {
  active: new Set<string>(),
  recentCaptains: new Set<string>(),
};

const ids = (rows: { id: string }[]) => rows.map(r => r.id);

describe('draft pool (S10.84)', () => {
  it('a player is called by the name and still found by the nickname (S10.95)', () => {
    const boss = {
      ...player('z', 'Zane P.'),
      wholeName: 'Zane Petrov',
      user: { name: 'Zane', surname: 'Petrov', nickname: 'Boss' },
    };
    const rows = draftPool([...PLAYERS, boss], {
      activity: NO_HISTORY,
      system: 'Ancient',
      season: '2026',
      query: 'boss',
    });
    expect(rows.map(r => r.name)).toEqual(['Zane Petrov']);
  });

  it('filters by "is / is not": the active, the rare, the recent captains, both at once', () => {
    const pool = (filters: SelectFilterState) =>
      ids(
        draftPool(PLAYERS, {
          activity: ACTIVITY,
          system: 'Ancient',
          season: '2026',
          query: '',
          filters,
        }),
      );
    const is = { on: true, op: 'is' } as const;
    const isNot = { on: true, op: 'isNot' } as const;
    expect(pool({ active: is })).toEqual(['a', 'c']);
    expect(pool({ active: isNot })).toEqual(['b']);
    expect(pool({ active: { on: false, op: 'is' } })).toEqual(['a', 'b', 'c']);
    expect(pool({})).toEqual(['a', 'b', 'c']);
    expect(pool({ recentCaptain: is })).toEqual(['c']);
    expect(pool({ active: is, recentCaptain: isNot })).toEqual(['a']);
  });

  it('shows everybody when there is no history to tell who is active', () => {
    const rows = draftPool(PLAYERS, {
      activity: NO_HISTORY,
      system: 'Ancient',
      season: '2026',
      filters: { active: { on: true, op: 'is' } },
      query: '',
    });
    expect(ids(rows)).toEqual(['a', 'b', 'c']);
  });

  it('searches the name without case and sorts by name', () => {
    const rows = draftPool(PLAYERS, {
      activity: ACTIVITY,
      system: 'Ancient',
      season: '2026',
      query: ' ch ',
    });
    expect(ids(rows)).toEqual(['c']);
  });

  it('carries the goals, assists, plus-minus and last result of the season in the chosen system', () => {
    const base = {
      activity: ACTIVITY,
      season: '2026',
      query: '',
    };
    const [alex] = draftPool(PLAYERS, { ...base, system: 'Ancient' });
    expect(alex.stats).toEqual({ goals: 4, assists: 2, pm: 5, lr: 1 });
    const [alexPositional] = draftPool(PLAYERS, {
      ...base,
      system: 'Positional',
    });
    expect(alexPositional.stats).toEqual({
      goals: 4,
      assists: 2,
      pm: -5,
      lr: -1,
    });
  });

  it('has no numbers for a player without a game in the season', () => {
    const rows = draftPool(PLAYERS, {
      activity: ACTIVITY,
      system: 'Ancient',
      season: '2026',
      query: '',
    });
    expect(rows.find(r => r.id === 'b')?.stats).toBeNull();
  });

  describe('smart search of the wizard', () => {
    const SQUAD = [
      { ...player('a', 'Alex', season(4, 2, 5, 1)), number: 7, position: 'GK' },
      { ...player('b', 'Boris'), number: 17, position: 'DEF' },
      { ...player('c', 'Chris', season(0, 1, -2, -1)), number: 9 },
    ];
    const base = {
      activity: ACTIVITY,
      system: 'Ancient' as const,
      season: '2026',
      query: '',
    };

    it('finds a player by the start of his number', () => {
      expect(ids(draftPool(SQUAD, { ...base, query: '7' }))).toEqual(['a']);
      expect(ids(draftPool(SQUAD, { ...base, query: '1' }))).toEqual(['b']);
    });

    const at = (squad: Parameters<typeof draftPool>[0], ...keys: string[]) =>
      ids(
        draftPool(squad, base).filter(r =>
          keys.some(key => matchesPosition(r, key)),
        ),
      );

    it('narrows by the preferred position; a player without one is found by "None"', () => {
      expect(at(SQUAD, 'DEF')).toEqual(['b']);
      expect(at(SQUAD, 'None')).toEqual(['c']);
    });

    it('several positions together leave the players of any of them, none chosen leaves all (S10.84)', () => {
      const rows = draftPool(SQUAD, base);
      expect(ids(byPositions(rows, ['DEF', 'None']))).toEqual(['b', 'c']);
      expect(ids(byPositions(rows, ['GK', 'DS']))).toEqual(['a']);
      expect(ids(byPositions(rows, []))).toEqual(['a', 'b', 'c']);
    });

    it('narrows by the code of the preferred position as by the role (S10.88, S10.113)', () => {
      const squad = [
        { ...player('b', 'Boris'), position: 'DEF', positionDetail: 'SEA' },
        { ...player('d', 'Dima'), position: 'DEF', positionDetail: 'CENTER' },
        { ...player('e', 'Egor'), position: 'DEF' },
        { ...player('f', 'Fedor'), position: 'FWD', positionDetail: 'SEA' },
      ];
      expect(at(squad, 'DS')).toEqual(['b']);
      expect(at(squad, 'FS')).toEqual(['f']);
      expect(at(squad, 'DEF')).toEqual(['b', 'd', 'e']);
      expect(draftPool(squad, base).find(r => r.id === 'b')).toMatchObject({
        position: 'DEF',
        positionDetail: 'SEA',
      });
    });

    it('counts the players of every role and code for the chips of the filter (S10.113)', () => {
      const squad = [
        { ...player('a', 'Alex'), position: 'GK' },
        { ...player('b', 'Boris'), position: 'DEF', positionDetail: 'SEA' },
        { ...player('d', 'Dima'), position: 'DEF', positionDetail: 'SEA' },
        { ...player('e', 'Egor'), position: 'DEF' },
        { ...player('f', 'Fedor'), position: 'MID', positionDetail: 'HOLD' },
        player('g', 'Gleb'),
      ];
      expect(positionCounts(draftPool(squad, base))).toEqual({
        All: 6,
        GK: 1,
        DEF: 3,
        DS: 2,
        MID: 1,
        MH: 1,
        None: 1,
      });
      expect(positionCounts([])).toEqual({ All: 0 });
    });

    it('sorts a new season with no games yet by the points of the career, the best first', () => {
      const career = (points: number) => ({
        ...season(0, 0, 0, 0),
        ancientRatingSystem: {
          plusMinus: 0,
          lastResult: 0,
          totalPoints: points,
        },
      });
      const squad = [
        { ...player('a', 'Alex'), metadata: { byCareer: career(10) } },
        { ...player('b', 'Boris'), metadata: { byCareer: career(40) } },
        { ...player('c', 'Chris'), metadata: { byCareer: career(25) } },
        player('d', 'Dima'),
      ];
      const rows = draftPool(squad, { ...base, sort: 'points' });
      expect(ids(rows)).toEqual(['b', 'c', 'a', 'd']);
      expect(rows.map(r => r.careerPoints)).toEqual([40, 25, 10, 0]);
      expect(rows[0].points).toBe(0);
    });

    it('sorts by the points of the season when asked, the best first', () => {
      const rows = draftPool(
        SQUAD.map((p, i) => ({
          ...p,
          metadata: {
            bySeason: {
              '2026': {
                ...season(0, 0, 0, 0),
                ancientRatingSystem: {
                  plusMinus: 0,
                  lastResult: 0,
                  totalPoints: [3, 9, 5][i],
                },
              },
            },
          },
        })),
        { ...base, sort: 'points' },
      );
      expect(ids(rows)).toEqual(['b', 'c', 'a']);
    });

    it('carries the number, the preferred position, the games and the points', () => {
      const [alex] = draftPool(SQUAD, base);
      expect(alex).toMatchObject({
        number: 7,
        position: 'GK',
        games: 3,
        points: 0,
      });
      const boris = draftPool(SQUAD, base).find(r => r.id === 'b')!;
      expect(boris).toMatchObject({ games: 0, points: 0, position: 'DEF' });
    });
  });

  it('writes the numbers as goals/assists/±/LP with signs', () => {
    expect(draftStatLine({ goals: 4, assists: 2, pm: 5, lr: -1 })).toBe(
      '4/2/+5/-1',
    );
    expect(draftStatLine(null)).toBe('—');
  });

  it('the numbers of the season as chips with the icons and names of the metrics (S10.127)', () => {
    const chips = draftStatChips({
      games: 3,
      points: 7,
      stats: { goals: 4, assists: 2, pm: 5, lr: -1 },
    });
    expect(chips.map(c => [c.label, c.value])).toEqual([
      ['Games played', '3'],
      ['Points', '7'],
      ['Goals', '4'],
      ['Assists', '2'],
      ['Plus-minus', '+5'],
      ['Balance', '-1'],
    ]);
    expect(chips.every(c => c.icon)).toBe(true);
    expect(draftStatChips({ games: 0, points: 0, stats: null })).toEqual([]);
  });
});
