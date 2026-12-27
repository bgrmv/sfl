import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  activeFilters,
  apiRange,
  effectiveRole,
  effectiveSystem,
  hasPositionalScope,
  filterToPick,
  parseQuery,
  personalDefaults,
  pickToFilter,
  toParams,
  roundGroups,
  roundKey,
  roundLabel,
  roundOptions,
  withFrom,
  withScope,
  withSeason,
  withTo,
  withValues,
  type RoundOption,
  type StatsQuery,
} from './stats-query';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

// 22.12.2026 is in S26/27 (the season ends in 2027)
const TODAY = new Date('2026-12-22T12:00:00Z');
const base = (over: Partial<StatsQuery> = {}): StatsQuery => ({
  ...parseQuery({}, TODAY),
  ...over,
});

describe('the defaults: the current season, the old system, the table', () => {
  it('reads an empty address as the current season', () => {
    expect(parseQuery({}, TODAY)).toMatchObject({
      scope: 'season',
      season: 2027,
      system: 'Ancient',
      values: 'total',
      min: 0,
      role: null,
      active: true,
      captains: false,
      drafts: false,
      q: '',
      sort: null,
      view: 'table',
    });
  });

  it('writes nothing for the defaults, so the address stays short', () => {
    expect(toParams(base(), TODAY)).toEqual({
      scope: null,
      season: null,
      from: null,
      to: null,
      system: null,
      values: null,
      min: null,
      role: null,
      active: null,
      captains: null,
      drafts: null,
      q: null,
      sort: null,
      view: null,
    });
  });
});

describe('the address keeps the state and gives it back', () => {
  it('a career from game to game with every filter goes there and back unchanged', () => {
    const q = base({
      scope: 'career',
      from: { season: 2026, number: 30 },
      to: { season: 2027, number: 4 },
      system: 'Positional',
      values: 'game',
      min: 5,
      role: 'DEF',
      active: false,
      captains: true,
      q: 'vanya',
      sort: { key: 'goals', dir: 'desc' },
      view: 'cards',
    });
    const params = toParams(q, TODAY);
    expect(params).toMatchObject({
      scope: 'career',
      from: '25-26.30',
      to: '26-27.4',
      system: 'positional',
      active: '0',
      captains: '1',
      sort: '-goals',
    });
    expect(
      parseQuery(
        Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== null),
        ) as Record<string, string>,
        TODAY,
      ),
    ).toEqual(q);
  });

  it('a season is written by both years', () => {
    expect(toParams(base({ season: 2024 }), TODAY).season).toBe('23-24');
    expect(parseQuery({ season: '23-24' }, TODAY).season).toBe(2024);
  });

  it('a link of the old mode «period» opens the career with the same games', () => {
    expect(
      parseQuery({ scope: 'period', from: '25-26.30', to: '26-27.4' }, TODAY),
    ).toMatchObject({
      scope: 'career',
      from: { season: 2026, number: 30 },
      to: { season: 2027, number: 4 },
    });
  });

  it('a season keeps only the games inside it; swapped ends are put in order', () => {
    expect(
      parseQuery({ season: '25-26', from: '24-25.3', to: '25-26.9' }, TODAY),
    ).toMatchObject({ from: null, to: { season: 2026, number: 9 } });
    expect(parseQuery({ from: '26-27.9', to: '26-27.3' }, TODAY)).toMatchObject(
      {
        from: { season: 2027, number: 3 },
        to: { season: 2027, number: 9 },
      },
    );
  });

  it('ignores what it cannot read and keeps the default', () => {
    expect(
      parseQuery(
        { scope: 'x', season: '1900', min: '-3', system: 'foo', from: '1' },
        TODAY,
      ),
    ).toMatchObject({
      scope: 'season',
      season: 2027,
      from: null,
      min: 0,
      system: 'Ancient',
    });
  });
});

const rounds: RoundOption[] = [
  { season: 2026, number: 51, date: '2026-11-21' },
  { season: 2026, number: 52, date: '2026-11-28' },
  { season: 2027, number: 1, date: '2026-12-05' },
  { season: 2027, number: 2, date: '2026-12-12' },
  { season: 2027, number: 3, date: '2026-12-19' },
];

describe('the mode and the games «from … to …» decide which games count', () => {
  it('a season asks for its weeks, a career for every game, a range for its ends', () => {
    expect(apiRange(base({ season: 2026 }))).toEqual({
      from: '2026-1',
      to: '2026-53',
    });
    expect(apiRange(base({ scope: 'career' }))).toEqual({});
    expect(
      apiRange(base({ season: 2027, from: { season: 2027, number: 2 } })),
    ).toEqual({ from: '2027-2', to: '2027-53' });
    expect(
      apiRange(base({ scope: 'career', to: { season: 2026, number: 52 } })),
    ).toEqual({ to: '2026-52' });
  });

  it('the pickers offer the games of the season, or every game for the career', () => {
    expect(roundOptions(rounds, base({ season: 2027 })).length).toBe(3);
    expect(roundOptions(rounds, base({ scope: 'career' })).length).toBe(5);
  });

  it('another mode or season counts all its games again', () => {
    const narrowed = base({ from: { season: 2027, number: 2 } });
    expect(withScope(narrowed, 'career')).toMatchObject({
      scope: 'career',
      from: null,
      to: null,
    });
    expect(withSeason(narrowed, 2026)).toMatchObject({
      season: 2026,
      from: null,
    });
  });

  it('never makes an empty range: an end moved past the other drags it along', () => {
    const options = roundOptions(rounds, base({ scope: 'career' }));
    const q = base({
      scope: 'career',
      from: { season: 2026, number: 52 },
      to: { season: 2027, number: 1 },
    });
    expect(withFrom(q, { season: 2027, number: 2 }, options)).toMatchObject({
      from: { season: 2027, number: 2 },
      to: { season: 2027, number: 2 },
    });
    expect(withTo(q, { season: 2026, number: 51 }, options)).toMatchObject({
      from: null,
      to: { season: 2026, number: 51 },
    });
  });

  it('the first and the last game of the mode are no filter and leave the address', () => {
    const options = roundOptions(rounds, base());
    const q = base({ from: { season: 2027, number: 2 } });
    expect(withFrom(q, { season: 2027, number: 1 }, options).from).toBeNull();
    expect(withTo(q, { season: 2027, number: 3 }, options).to).toBeNull();
  });
});

describe('the positional system exists from S26/27 only (S10.127)', () => {
  it('is there for a season from S26/27, the career and a range that reaches S26/27', () => {
    expect(hasPositionalScope(base({ season: 2027 }))).toBe(true);
    expect(hasPositionalScope(base({ scope: 'career' }))).toBe(true);
    expect(
      hasPositionalScope(
        base({ scope: 'career', from: { season: 2025, number: 1 } }),
      ),
    ).toBe(true);
  });

  it('is not there before: the system falls back to the old one and the role filter is off', () => {
    const old = base({ season: 2026, system: 'Positional', role: 'GK' });
    expect(hasPositionalScope(old)).toBe(false);
    expect(effectiveSystem(old)).toBe('Ancient');
    expect(
      hasPositionalScope(
        base({ scope: 'career', to: { season: 2026, number: 53 } }),
      ),
    ).toBe(false);
  });
});

describe('per game asks for a threshold of games', () => {
  it('switching to per game sets 5 games if there was none, back to totals keeps it', () => {
    const perGame = withValues(base(), 'game');
    expect(perGame).toMatchObject({ values: 'game', min: 5 });
    expect(withValues(base({ min: 10 }), 'game').min).toBe(10);
    expect(withValues(perGame, 'total')).toMatchObject({
      values: 'total',
      min: 5,
    });
  });
});

describe('drafts: a preview for those who confirm games', () => {
  it('the address keeps the choice', () => {
    const q = parseQuery({ drafts: '1' }, TODAY);
    expect(q.drafts).toBe(true);
    expect(toParams(q, TODAY).drafts).toBe('1');
  });

  it('the server is asked for drafts only by someone allowed to see them', () => {
    const q = base({ drafts: true });
    expect(apiRange(q, true)).toMatchObject({ drafts: '1' });
    expect(apiRange(q, false)).not.toHaveProperty('drafts');
    expect(apiRange(base(), true)).not.toHaveProperty('drafts');
  });

  it('a draft game says so in the pickers', () => {
    expect(
      roundLabel({
        season: 2027,
        number: 12,
        date: '2027-03-06T10:00:00Z',
        draft: true,
      }),
    ).toBe('Game 12 · 6 March 2027 · draft');
  });
});

describe('the pickers name the games', () => {
  it('a game is its number and its date, the value its season and week', () => {
    expect(
      roundLabel({ season: 2027, number: 5, date: '2027-01-02T10:00:00Z' }),
    ).toBe('Game 5 · 2 January 2027');
    expect(roundKey({ season: 2027, number: 5 })).toBe('2027-5');
  });

  it('groups the games by season, in their order', () => {
    expect(roundGroups(rounds).map(g => [g.season, g.rounds.length])).toEqual([
      [2026, 2],
      [2027, 3],
    ]);
  });
});

describe('the threshold of games belongs to per game (owner 2026-12-22)', () => {
  it('totals leave it out of the address', () => {
    expect(toParams(base({ min: 5 }), TODAY).min).toBeNull();
    expect(toParams(base({ min: 5, values: 'game' }), TODAY).min).toBe('5');
  });
});

describe('the role filter belongs to the positional system (owner 2026-12-22)', () => {
  it('is off in the old system even for a season with roles', () => {
    expect(effectiveRole(base({ season: 2027, role: 'GK' }))).toBeNull();
    expect(
      effectiveRole(base({ season: 2027, role: 'GK', system: 'Positional' })),
    ).toBe('GK');
  });
});

describe('the beach pitch of the wizard as the position filter', () => {
  it('a cell gives a code with a side, a role alone, or None for «No position»', () => {
    expect(pickToFilter({ role: 'DEF', detail: 'SEA' })).toBe('DS');
    expect(pickToFilter({ role: 'MID', detail: '' })).toBe('MID');
    expect(pickToFilter({ role: 'GK', detail: '' })).toBe('GK');
    expect(pickToFilter({ role: '', detail: '' })).toBe('None');
  });

  it('the filter goes back to the cell; all positions choose no cell', () => {
    expect(filterToPick('DS')).toEqual({ role: 'DEF', detail: 'SEA' });
    expect(filterToPick('FWD')).toEqual({ role: 'FWD', detail: '' });
    expect(filterToPick(null)).toEqual({ role: '', detail: '' });
  });
});

describe('the preferences of the person (S10.169)', () => {
  const mine = (preferences: Parameters<typeof personalDefaults>[0]) =>
    personalDefaults(preferences, 'Ancient', TODAY);
  /** The state written to the address and read back by me and by a reader without preferences. */
  const roundTrip = (q: StatsQuery, own: StatsQuery) => {
    const params = Object.fromEntries(
      Object.entries(toParams(q, TODAY, own)).map(([k, v]) => [
        k,
        v ?? undefined,
      ]),
    );
    return {
      me: parseQuery(params, TODAY, own),
      other: parseQuery(params, TODAY),
    };
  };

  it('nothing chosen: the defaults of the site', () => {
    expect(mine({})).toEqual(base());
  });

  it('an empty address opens as the person chose', () => {
    const own = mine({ season: 'career', view: 'cards', values: 'game' });
    expect(parseQuery({}, TODAY, own)).toMatchObject({
      scope: 'career',
      view: 'cards',
      values: 'game',
      min: 5,
    });
    expect(
      parseQuery({}, TODAY, mine({ season: 'last', lastSeason: 2025 })),
    ).toMatchObject({ scope: 'season', season: 2025 });
  });

  it('a last season out of range is the season of today', () => {
    for (const lastSeason of [undefined, 1999, 2028])
      expect(mine({ season: 'last', lastSeason }).season).toBe(2027);
  });

  it('the address wins: a link to a season is not turned into my career', () => {
    const own = mine({ season: 'career' });
    expect(parseQuery({ season: '24-25' }, TODAY, own)).toMatchObject({
      scope: 'season',
      season: 2025,
    });
    expect(
      parseQuery(
        { scope: 'season' },
        TODAY,
        mine({ season: 'last', lastSeason: 2025 }),
      ).season,
    ).toBe(2027);
  });

  it('every state is told to me and to another reader the same, whatever my defaults are', () => {
    const owns = [
      mine({}),
      mine({ season: 'career', view: 'cards', values: 'game' }),
      personalDefaults(
        { season: 'last', lastSeason: 2025 },
        'Positional',
        TODAY,
      ),
    ];
    for (const own of owns)
      for (const scope of ['season', 'career'] as const)
        for (const season of [2027, 2025])
          for (const system of ['Ancient', 'Positional'] as const)
            for (const values of ['total', 'game'] as const)
              for (const view of ['table', 'cards'] as const) {
                const q = base({ scope, season, system, values, view });
                const { me, other } = roundTrip(q, own);
                // The career has no season of its own
                const expected =
                  scope === 'career' ? { ...q, season: 2027 } : q;
                expect(me).toEqual(expected);
                expect(other).toEqual(expected);
              }
  });
});

describe('the filters in words, Russian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('ru');
    await loadTexts('ru');
  });
  afterEach(() => showLanguage('en'));

  it('names each filter that acts', () => {
    const q = {
      ...base(),
      scope: 'career' as const,
      from: { season: 2026, number: 5 },
      values: 'game' as const,
      min: 5,
      active: false,
    };
    expect(activeFilters(q).map(f => f.label)).toEqual([
      'С матча 5, S25/26',
      'От 5 матчей',
      'С неактивными',
    ]);
  });

  it('a game of the list has its number, date and state', () => {
    expect(
      roundLabel({
        season: 2027,
        number: 5,
        date: '2027-01-02T10:00:00.000Z',
        draft: true,
      }),
    ).toBe('Матч 5 · 2 января 2027 · черновик');
  });
});
