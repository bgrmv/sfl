import { describe, expect, it } from 'vitest';
import { draftPool, draftStatLine } from './draft-pool';

const season = (goals: number, assists: number, pm: number, lr: number) => ({
  totalGames: 3,
  totalGoals: goals,
  totalAssists: assists,
  ancientRatingSystem: { plusMinus: pm, lastResult: lr, totalPoints: 0 },
  positionalRatingSystem: { plusMinus: -pm, lastResult: -lr, totalPoints: 0 },
});

const player = (
  id: string,
  nickname: string,
  m?: ReturnType<typeof season>,
) => ({
  id,
  nickname,
  metadata: m ? { bySeason: { '2026': m } } : undefined,
});

const PLAYERS = [
  player('a', 'Alex', season(4, 2, 5, 1)),
  player('b', 'Boris'),
  player('c', 'Chris', season(0, 1, -2, -1)),
];
const ACTIVE = new Set(['a', 'c']);

const ids = (rows: { id: string }[]) => rows.map(r => r.id);

describe('draft pool (S10.84)', () => {
  it('shows the active players by default, the rare ones when asked', () => {
    const base = { active: ACTIVE, system: 'Ancient' as const, season: '2026' };
    expect(
      ids(draftPool(PLAYERS, { ...base, status: 'active', query: '' })),
    ).toEqual(['a', 'c']);
    expect(
      ids(draftPool(PLAYERS, { ...base, status: 'rare', query: '' })),
    ).toEqual(['b']);
    expect(
      ids(draftPool(PLAYERS, { ...base, status: 'any', query: '' })),
    ).toEqual(['a', 'b', 'c']);
  });

  it('shows everybody when there is no history to tell who is active', () => {
    const rows = draftPool(PLAYERS, {
      active: new Set(),
      system: 'Ancient',
      season: '2026',
      status: 'active',
      query: '',
    });
    expect(ids(rows)).toEqual(['a', 'b', 'c']);
  });

  it('searches the nickname without case and sorts by name', () => {
    const rows = draftPool(PLAYERS, {
      active: ACTIVE,
      system: 'Ancient',
      season: '2026',
      status: 'any',
      query: ' ch ',
    });
    expect(ids(rows)).toEqual(['c']);
  });

  it('carries the goals, assists, plus-minus and last result of the season in the chosen system', () => {
    const base = {
      active: ACTIVE,
      season: '2026',
      status: 'any' as const,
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
      active: ACTIVE,
      system: 'Ancient',
      season: '2026',
      status: 'any',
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
      active: ACTIVE,
      system: 'Ancient' as const,
      season: '2026',
      status: 'any' as const,
      query: '',
    };

    it('finds a player by the start of his number', () => {
      expect(ids(draftPool(SQUAD, { ...base, query: '7' }))).toEqual(['a']);
      expect(ids(draftPool(SQUAD, { ...base, query: '1' }))).toEqual(['b']);
    });

    it('narrows by the preferred position; a player without one is found by "none"', () => {
      expect(ids(draftPool(SQUAD, { ...base, position: 'DEF' }))).toEqual([
        'b',
      ]);
      expect(ids(draftPool(SQUAD, { ...base, position: 'none' }))).toEqual([
        'c',
      ]);
    });

    it('narrows by the preferred direction as by the role (S10.88)', () => {
      const squad = [
        { ...player('b', 'Boris'), position: 'DEF', positionDetail: 'LB' },
        { ...player('d', 'Dima'), position: 'DEF', positionDetail: 'CB' },
        { ...player('e', 'Egor'), position: 'DEF' },
      ];
      expect(ids(draftPool(squad, { ...base, position: 'LB' }))).toEqual(['b']);
      expect(ids(draftPool(squad, { ...base, position: 'DEF' }))).toEqual([
        'b',
        'd',
        'e',
      ]);
      expect(draftPool(squad, base).find(r => r.id === 'b')).toMatchObject({
        position: 'DEF',
        positionDetail: 'LB',
      });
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
});
