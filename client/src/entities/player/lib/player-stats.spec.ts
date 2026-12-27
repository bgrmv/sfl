import { METRICS } from '@shared/config/metric-catalog';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PlayerSeasonGamesDTO } from '@sfl/schemas';
import {
  adminCallName,
  adminNameOf,
  adminNicknameUnder,
  callName,
  nicknameUnder,
  shownNickname,
  withNumber,
  lettersOf,
  pictureOf,
  captainedIn,
  captainForm,
  captainRecord,
  captainSides,
  seasonSaturdays,
  seasonTotals,
  formLetters,
  formInjuredOf,
  formOf,
  outcomesOf,
  mvpMedals,
  numberCards,
  playedSeasons,
  pointsPerGame,
  personParts,
  RANGE,
  PREVIOUS,
  rankingRows,
  signed,
  winRun,
  type MetadataView,
  type PlayerLike,
} from './player-stats';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

type SeasonGame = PlayerSeasonGamesDTO['games'][number];

const seasonGames: SeasonGame[] = [
  {
    id: 'g1',
    number: 1,
    ancient: { totalPoints: 3, outcome: 'W' },
    positional: { totalPoints: 5.5, outcome: 'W' },
  },
  {
    id: 'g3',
    number: 3,
    ancient: { totalPoints: 0, outcome: 'L' },
    positional: { totalPoints: -4, outcome: 'L' },
  },
];

const meta = (over: Partial<MetadataView> = {}): MetadataView => ({
  totalGames: 3,
  totalWonGames: 2,
  totalDraws: 0,
  totalLostGames: 1,
  totalGoals: 4,
  totalGoalsByFoot: 2,
  totalGoalsByHead: 2,
  totalGoalsByPenalty: 0,
  totalGoalsByOwn: 0,
  totalAssists: 1,
  totalMvp: 1,
  totalPlayedAsCaptain: 0,
  totalPlayedAsFirstDraft: 0,
  totalPlayedAsSecondDraft: 0,
  gamesIds: ['a', 'b', 'c'],
  gamesResults: [1, -1, 1],
  gamesMaxWinStreak: 1,
  captainedGamesIds: [],
  ancientRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 10 },
  positionalRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 14 },
  ...over,
});

/** A season before S26/27: no positional block at all (S10.133). */
const withoutPositional = (): MetadataView => {
  const m = meta();
  delete m.positionalRatingSystem;
  return m;
};

const player = (
  id: string,
  displayName: string,
  m: MetadataView | null,
  extra: Partial<PlayerLike> = {},
): PlayerLike => ({
  id,
  displayName,
  metadata: m ? { bySeason: { '2026': m }, byCareer: m } : {},
  ...extra,
});

describe('rankingRows', () => {
  it('orders by points of the chosen system and numbers the places', () => {
    const a = player('a', 'Anna', meta());
    const b = player(
      'b',
      'Boris',
      meta({
        ancientRatingSystem: { plusMinus: 0, lastResult: 0, totalPoints: 20 },
      }),
    );
    expect(
      rankingRows([a, b], '2026', 'Ancient').map(r => [r.name, r.rank]),
    ).toEqual([
      ['Boris', 1],
      ['Anna', 2],
    ]);
    expect(rankingRows([a, b], '2026', 'Positional')[0].name).toBe('Anna');
  });

  it('a row has the goals by kind: foot, head, penalty, own (S10.30)', () => {
    const a = player(
      'a',
      'Anna',
      meta({
        totalGoals: 6,
        totalGoalsByFoot: 2,
        totalGoalsByHead: 3,
        totalGoalsByPenalty: 1,
        totalGoalsByOwn: 1,
      }),
    );
    expect(rankingRows([a], '2026', 'Ancient')[0]).toMatchObject({
      goals: 6,
      foot: 2,
      head: 3,
      pen: 1,
      og: 1,
    });
  });

  it('the form marks the games of an injury, by their place in the form (owner 2026-12-22)', () => {
    const m = meta({
      positionalRatingSystem: {
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
        gamesOutcomes: ['W', 'W', 'L', 'W', 'D', 'W', 'L'],
        gamesInjured: [1, 3, 6],
      },
    });
    expect(formInjuredOf(m, 'Positional')).toEqual([1, 4]);
    expect(formInjuredOf(m, 'Ancient')).toEqual([]);
    const row = rankingRows([player('a', 'Anna', m)], '2026', 'Positional')[0];
    expect(row.formInjured).toEqual([1, 4]);
  });

  it('skips players without games in the season', () => {
    const none = player('n', 'None', meta({ totalGames: 0 }));
    const without = player('w', 'Without', null);
    expect(rankingRows([none, without], '2026', 'Ancient')).toEqual([]);
  });

  it('equal points share a place; the goals, then the name, only order the rows (S10.177)', () => {
    const a = player('a', 'Zed', meta({ totalGoals: 5 }));
    const b = player('b', 'Amy', meta({ totalGoals: 5 }));
    const c = player('c', 'Max', meta({ totalGoals: 9 }));
    expect(rankingRows([a, b, c], '2026', 'Ancient').map(r => r.name)).toEqual([
      'Max',
      'Amy',
      'Zed',
    ]);
    expect(rankingRows([a, b, c], '2026', 'Ancient').map(r => r.rank)).toEqual([
      1, 1, 1,
    ]);
  });

  it('a player without the positional block is not in the positional ranking (S10.133)', () => {
    const old = withoutPositional();
    const a = player('a', 'Anna', meta());
    const b = player('b', 'Old', old);
    expect(rankingRows([a, b], 'all', 'Positional').map(r => r.name)).toEqual([
      'Anna',
    ]);
    expect(rankingRows([a, b], 'all', 'Ancient')).toHaveLength(2);
  });

  it('reads a period of `GET /stats/players` with `range`, with the picture, the role and the activity (S10.30)', () => {
    const p: PlayerLike = {
      id: 'a',
      displayName: 'Anna',
      metadata: { byRange: meta() },
      active: true,
      mainRole: 'DEF',
      mainSide: 'SEA',
      user: { name: 'Anna', avatar: 'avatars/x' },
    };
    expect(rankingRows([p], RANGE, 'Ancient')[0]).toMatchObject({
      days: 3,
      avatar: 'avatars/x',
      role: 'DEF',
      side: 'SEA',
      active: true,
    });
  });

  it('a captain is who captained a game of the period, not the flag of the card (S10.30)', () => {
    const rows = rankingRows(
      [
        {
          id: 'a',
          displayName: 'Anna',
          metadata: { byRange: meta({ captainedGamesIds: ['g2'] }) },
        },
        // An old answer may still carry the flag of the card
        {
          id: 'b',
          displayName: 'Boris',
          isCaptain: true,
          metadata: { byRange: meta() },
        } as PlayerLike,
      ],
      RANGE,
      'Ancient',
    );
    expect(rows.map(r => [r.name, r.isCaptain])).toEqual([
      ['Anna', true],
      ['Boris', false],
    ]);
  });

  it('captainedIn: led a team in a game of the season or the career, the flag counts for nothing (S10.135)', () => {
    const p = {
      id: 'a',
      displayName: 'Anna',
      isCaptain: true,
      metadata: {
        bySeason: {
          '2026': meta({ captainedGamesIds: ['g1'] }),
          '2027': meta(),
        },
        byCareer: meta({ captainedGamesIds: ['g1'] }),
      },
    } as PlayerLike;
    expect(captainedIn(p)).toBe(true);
    expect(captainedIn(p, '2026')).toBe(true);
    expect(captainedIn(p, '2027')).toBe(false);
    expect(captainedIn({ ...p, metadata: {} })).toBe(false);
  });

  it('reads the table before the last game of the period with `previous` (S10.30)', () => {
    const p: PlayerLike = {
      id: 'a',
      displayName: 'Anna',
      metadata: { byRange: meta(), byPrevious: null },
    };
    const q: PlayerLike = {
      id: 'b',
      displayName: 'Bob',
      metadata: { byRange: meta(), byPrevious: meta() },
    };
    expect(rankingRows([p, q], PREVIOUS, 'Ancient').map(r => r.id)).toEqual([
      'b',
    ]);
  });

  it('a picture of the person wins over the photo of the admin', () => {
    const p: PlayerLike = {
      ...player('a', 'Anna', meta()),
      photo: 'avatars/admin',
      user: { avatar: 'https://own' },
    };
    expect(rankingRows([p], '2026', 'Ancient')[0].avatar).toBe('https://own');
  });

  it('reads the career with `all`', () => {
    expect(
      rankingRows([player('a', 'Anna', meta())], 'all', 'Ancient'),
    ).toHaveLength(1);
  });
});

describe('a season without the positional system (S10.133)', () => {
  it('has no outcomes and no numbers in it, not those of the old system', () => {
    const old = withoutPositional();
    expect(outcomesOf(old, 'Positional')).toEqual({
      won: 0,
      draws: 0,
      lost: 0,
      injuries: 0,
      outcomes: [],
    });
    expect(formOf(old, 'Positional')).toBe('');
  });
});

describe('form and signs', () => {
  it('turns results into letters, the last five', () => {
    expect(formLetters([1, 1, 0, -1, 1, -1])).toBe('WDLWL');
  });
  it('writes the sign into the text', () => {
    expect([signed(3), signed(-2), signed(0)]).toEqual(['+3', '-2', '0']);
  });
});

describe('player page helpers', () => {
  it('lists the played seasons, newest first', () => {
    const p: PlayerLike = {
      id: 'a',
      displayName: 'A',
      metadata: {
        bySeason: {
          '2024': meta(),
          '2026': meta(),
          '2025': meta({ totalGames: 0 }),
        },
      },
    };
    expect(playedSeasons(p)).toEqual(['2026', '2024']);
  });

  it('builds the cards, the place only when it is known', () => {
    const labels = (rank: number | null) =>
      numberCards(meta(), 'Ancient', rank).map(c => c.label);
    expect(labels(1)).toContain('Place');
    expect(labels(null)).not.toContain('Place');
    expect(
      numberCards(meta(), 'Ancient', null).find(c => c.label === 'Points')
        ?.value,
    ).toBe('10');
  });

  it('takes points per game in the chosen system, a loss of points as it is (S10.163)', () => {
    expect(pointsPerGame(seasonGames, 'Ancient')).toEqual([
      { v: 3, win: true, label: '1' },
      { v: 0, win: false, label: '3' },
    ]);
    expect(pointsPerGame(seasonGames, 'Positional')).toEqual([
      { v: 5.5, win: true, label: '1' },
      { v: -4, win: false, label: '3' },
    ]);
  });

  it('a game without the positional system is not in its chart (S10.127)', () => {
    const old = seasonGames.map(g => ({ ...g, positional: null }));
    expect(pointsPerGame(old, 'Positional')).toEqual([]);
    expect(pointsPerGame(old, 'Ancient')).toHaveLength(2);
  });

  it('reads the outcomes of the chosen system, the results of the games for an old record (S10.116)', () => {
    const m = meta({
      positionalRatingSystem: {
        plusMinus: 3,
        lastResult: 1,
        totalPoints: 14,
        totalWonGames: 1,
        totalDraws: 0,
        totalLostGames: 1,
        totalInjuries: 1,
        gamesOutcomes: ['W', 'L', 'I'],
      },
    });
    expect(outcomesOf(m, 'Positional')).toEqual({
      won: 1,
      draws: 0,
      lost: 1,
      injuries: 1,
      outcomes: ['W', 'L', 'I'],
    });
    expect(outcomesOf(m, 'Ancient').outcomes).toEqual(['W', 'L', 'W']);
    expect(formOf(m, 'Positional')).toBe('WLI');
    expect(numberCards(m, 'Positional', null)[0].sub).toBe(
      '1 W · 0 D · 1 L · 1 injured',
    );
    expect(
      captainRecord({ ...m, captainedGamesIds: ['a', 'c'] }, 'Positional'),
    ).toEqual({ games: 2, w: 1, d: 0, l: 0, rate: 50 });
  });

  it('every card of the player page explains a metric of the catalog (S10.109)', () => {
    const cards = numberCards(meta(), 'Ancient', 3);
    for (const c of cards)
      expect(Object.keys(METRICS), c.label).toContain(c.metric);
    expect(cards.map(c => c.label)).toContain('Balance');
    expect(cards.map(c => c.label)).not.toContain('LR');
  });

  it('counts the record of a captain from the games he captained', () => {
    const m = meta({ captainedGamesIds: ['a', 'b'] });
    expect(captainRecord(m)).toEqual({ games: 2, w: 1, d: 0, l: 1, rate: 50 });
    expect(captainRecord(meta()).rate).toBe(0);
  });

  it('in a career the positional record is of its own games, the last ones (S10.149)', () => {
    const m = meta({
      gamesIds: ['old1', 'old2', 'new1', 'new2'],
      gamesResults: [1, 1, -1, 1],
      captainedGamesIds: ['old1', 'new1', 'new2'],
      positionalRatingSystem: {
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
        gamesOutcomes: ['L', 'W'],
      },
    });
    expect(captainRecord(m, 'Positional')).toEqual({
      games: 2,
      w: 1,
      d: 0,
      l: 1,
      rate: 50,
    });
    expect(captainRecord(m, 'Ancient').games).toBe(3);
  });
});

describe('a captain is judged by the games he led (S10.165)', () => {
  const m = meta({
    gamesIds: ['a', 'b', 'c', 'd', 'e'],
    gamesResults: [0, 1, 1, 1, -1],
    captainedGamesIds: ['b', 'd'],
    positionalRatingSystem: {
      plusMinus: 0,
      lastResult: 0,
      totalPoints: 0,
      gamesOutcomes: ['D', 'I', 'W', 'W', 'L'],
      gamesInjured: [1, 2],
    },
  });

  it('the form and the streak leave out the games he only played', () => {
    expect(captainForm(m, 'Ancient')).toEqual({
      form: 'WW',
      formInjured: [],
      streak: 2,
    });
  });

  it('the positional form marks an injury at its place in the form', () => {
    expect(captainForm(m, 'Positional')).toEqual({
      form: 'IW',
      formInjured: [0],
      streak: 1,
    });
  });

  it('the drafts and the goal difference are those of his team', () => {
    const games = [
      { number: 1, first: 'x', second: 'y', scoreFirst: 5, scoreSecond: 3 },
      { number: 2, first: 'z', second: 'x', scoreFirst: 1, scoreSecond: 4 },
      { number: 3, first: 'y', second: 'z', scoreFirst: 0, scoreSecond: 9 },
    ];
    expect(captainSides(games, 'x')).toEqual({
      first: 1,
      second: 1,
      plusMinus: 5,
    });
  });
});

describe('seasonTotals (S10.165)', () => {
  it('counts the games of the season, not the most games of one person', () => {
    const of = (id: string, gamesIds: string[], goals: number, own = 0) =>
      ({
        id,
        nickname: id,
        metadata: {
          bySeason: {
            2027: meta({
              totalGames: gamesIds.length,
              gamesIds,
              totalGoals: goals,
              totalGoalsByOwn: own,
            }),
          },
        },
      }) as unknown as PlayerLike;
    const players = [of('p', ['a', 'b'], 3), of('q', ['b', 'c'], 1, 1)];
    expect(seasonTotals(players, '2027')).toEqual({
      games: 3,
      goals: 5,
      players: 2,
    });
    expect(seasonTotals(players, '2026').games).toBe(0);
  });
});

describe('Saturdays of the season', () => {
  it('marks every Saturday: played with points, missed, not played yet', () => {
    const cells = seasonSaturdays(seasonGames, 'Ancient', 6, 4);
    expect(cells.map(c => c.state)).toEqual([
      'played',
      'missed',
      'played',
      'missed',
      'future',
      'future',
    ]);
    expect(cells[0]).toEqual({ n: 1, state: 'played', points: 3, win: true });
    expect(cells[2].win).toBe(false);
    expect(cells[1].points).toBeNull();
  });
});

describe('MVP medals of a player (S10.101)', () => {
  it('counts gold, silver and bronze in order; none before the medals', () => {
    expect(mvpMedals(meta())).toEqual([]);
    expect(
      mvpMedals(
        meta({ totalMvpGold: 2, totalMvpSilver: 0, totalMvpBronze: 1 }),
      ),
    ).toEqual([
      { place: 1, name: 'Gold', count: 2 },
      { place: 2, name: 'Silver', count: 0 },
      { place: 3, name: 'Bronze', count: 1 },
    ]);
  });

  it('the MVP card tells the medals under the number', () => {
    const mvp = (m: MetadataView) =>
      numberCards(m, 'Ancient', null).find(c => c.label === 'MVP')!;
    expect(mvp(meta()).sub).toBe('');
    expect(
      mvp(meta({ totalMvp: 3, totalMvpGold: 2, totalMvpBronze: 1 })).sub,
    ).toBe('Gold 2 · Silver 0 · Bronze 1');
  });
});

describe('first and winning goals of a player (S10.97)', () => {
  const goals = (m: MetadataView) =>
    numberCards(m, 'Ancient', null).find(c => c.label === 'Goals')!;

  it('the goals card tells the first and the winning goals when there are any', () => {
    expect(goals(meta({ totalGoals: 4, totalGames: 2 })).sub).toBe(
      '2.0 per day',
    );
    expect(
      goals(
        meta({
          totalGoals: 4,
          totalGames: 2,
          totalFirstGoals: 2,
          totalWinningGoals: 1,
        }),
      ).sub,
    ).toBe('2.0 per day · first 2 · winning 1');
  });
});

describe('personParts: the name, the nickname and the surname of a tooltip (S10.154)', () => {
  it('the nickname of the person (S10.155); trimmed', () => {
    expect(
      personParts({
        user: { name: ' Ivan', nickname: ' Vanya ', surname: 'Petrov ' },
      }),
    ).toEqual({
      name: 'Ivan',
      nickname: 'Vanya',
      surname: 'Petrov',
    });
  });

  it('a person without a nickname, or no person: empty parts', () => {
    expect(personParts({ user: { name: 'Ivan' } })).toEqual({
      name: 'Ivan',
      nickname: '',
      surname: '',
    });
    expect(personParts({ user: 'u1' })).toEqual({
      name: '',
      nickname: '',
      surname: '',
    });
  });
});

describe('nicknameUnder: the line under the name (S10.95)', () => {
  const player = (displayName: string, user?: PlayerLike['user']) => ({
    id: 'a',
    displayName,
    user,
  });

  it('the nickname of the person; not twice when he is shown by it', () => {
    expect(nicknameUnder(player('Ivan P.', { nickname: ' Vanya ' }))).toBe(
      'Vanya',
    );
    expect(nicknameUnder(player('Vanya', { nickname: 'Vanya' }))).toBe('');
    expect(nicknameUnder(player('Ivan P.', 'u1'))).toBe('');
    expect(nicknameUnder(player('Ivan P.'))).toBe('');
  });
});

describe('the names outside the admin area keep a hidden surname hidden (S10.95, S10.168)', () => {
  const staffSees = {
    id: 'a',
    displayName: 'Ivan P.',
    wholeName: 'Ivan Petrov',
    user: {
      name: 'Ivan',
      surname: 'Petrov',
      surnameHidden: true,
      nickname: 'Vanya',
    },
  };
  const bySurname = {
    ...staffSees,
    user: { ...staffSees.user, nickname: 'Petrov' },
  };

  it('a team is called by the nickname, else "Ivan P."', () => {
    expect(callName(staffSees)).toBe('Vanya');
    expect(callName({ displayName: 'Ivan P.', user: { name: 'Ivan' } })).toBe(
      'Ivan P.',
    );
    expect(callName({ displayName: 'Ivan P.' })).toBe('Ivan P.');
  });

  it('a nickname equal to the surname is not shown, even when the staff looks', () => {
    expect(callName(bySurname)).toBe('Ivan P.');
    expect(nicknameUnder(bySurname)).toBe('');
    // Open: the nickname is as the person wrote it
    const open = { ...bySurname.user, surnameHidden: false };
    expect(callName({ ...bySurname, user: open })).toBe('Petrov');
  });

  it('the admin area shows everything', () => {
    expect(adminNameOf(staffSees)).toBe('Ivan Petrov');
    expect(adminNameOf({ displayName: 'Ivan P.' })).toBe('Ivan P.');
    expect(adminCallName(bySurname)).toBe('Petrov');
    expect(adminCallName({ ...staffSees, user: { name: 'Ivan' } })).toBe(
      'Ivan Petrov',
    );
    expect(adminNicknameUnder(bySurname)).toBe('Petrov');
    expect(
      adminNicknameUnder({
        displayName: 'Vanya',
        wholeName: 'Vanya',
        user: { nickname: 'Vanya' },
      }),
    ).toBe('');
  });
});

describe('withNumber (S10.95)', () => {
  it('the number once, also for a namesake who has it in the name', () => {
    expect(withNumber({ displayName: 'Ivan P.', number: 7 })).toBe(
      'Ivan P. #7',
    );
    expect(withNumber({ displayName: 'Ivan P. #7', number: 7 })).toBe(
      'Ivan P. #7',
    );
    expect(withNumber({ displayName: 'Ivan P.', number: null })).toBe(
      'Ivan P.',
    );
  });
});

describe('lettersOf: the letters without a picture (S13.10)', () => {
  it.each([
    [{ name: 'Ivan', initials: 'IP' }, 'IP'],
    [{ name: 'Ivan' }, 'OW'],
    [undefined, 'OW'],
  ])('%j: %s', (user, letters) => {
    expect(lettersOf({ displayName: 'Owl', user })).toBe(letters);
  });
});

describe('pictureOf: one order for every screen (S15.4)', () => {
  const player = (own: string, photo: string) =>
    ({ user: { avatar: own }, photo }) as unknown as Parameters<
      typeof pictureOf
    >[0];

  it.each([
    ['own', 'admin', 'own'],
    ['own', '', 'own'],
    ['', 'admin', 'admin'],
    ['', '', null],
  ])('own %j, admin %j: %j', (own, photo, shown) => {
    expect(pictureOf(player(own, photo))).toBe(shown);
  });

  it('a player without an account shows the photo of the admin', () => {
    const p = { user: 'u1', photo: 'admin' } as unknown as Parameters<
      typeof pictureOf
    >[0];
    expect(pictureOf(p)).toBe('admin');
  });
});

describe('winRun: the wins in a row that still go on (S10.192)', () => {
  it('counts the wins in a row up to the last game only', () => {
    expect(winRun(['W', 'L', 'W', 'W'])).toBe(2);
    expect(winRun(['W', 'W', 'D'])).toBe(0);
    expect(winRun([])).toBe(0);
  });
});

describe('the numbers of a player in Russian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('ru');
    await loadTexts('ru');
  });
  afterEach(() => showLanguage('en'));

  it('the tiles have Russian names and a comma in a fraction', () => {
    const cards = numberCards(meta(), 'Ancient', 1);
    expect(cards.map(c => c.label)).toEqual(
      expect.arrayContaining(['Матчи', 'Голы', 'Место', 'Процент побед']),
    );
    expect(cards.find(c => c.metric === 'points')?.sub).toMatch(
      /^\d+,\d за матч$/,
    );
    expect(cards.find(c => c.metric === 'winRate')?.value).toMatch(/%$/);
  });

  it('a half keeps its sign and gets a comma', () => {
    expect([0.5, -0.5, 0].map(signed)).toEqual(['+0,5', '-0,5', '0']);
  });
});

describe('a hidden nickname outside the admin area (S10.218)', () => {
  const player = {
    id: 'a',
    displayName: 'Ivan Petrov',
    wholeName: 'Ivan Petrov',
    user: {
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Vanya',
      nicknameHidden: true,
    },
  };

  it('the staff reads it in the admin area only', () => {
    expect(shownNickname(player)).toBe('');
    expect(nicknameUnder(player)).toBe('');
    expect(callName(player)).toBe('Ivan Petrov');
    expect(adminNicknameUnder(player)).toBe('Vanya');
    expect(adminCallName(player)).toBe('Vanya');
  });
});
