import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { roundName, tournamentView } from './tournament-view';

const game = (
  number: number,
  first: string,
  second: string,
  scoreFirst: number,
  scoreSecond: number,
  status = 'published',
) => ({
  status,
  number,
  metadata: {
    captainFirstDraft: first,
    captainSecondDraft: second,
    scoreFirstDraft: scoreFirst,
    scoreSecondDraft: scoreSecond,
  },
});

const players = [
  { id: 'a', displayName: 'Falcon', user: { nickname: 'Nick Falcon' } },
  { id: 'b', displayName: 'Wolf', user: { nickname: 'Nick Wolf' } },
  { id: 'c', displayName: 'Lynx', user: { nickname: 'Nick Lynx' } },
  { id: 'r', displayName: 'Raven', user: { nickname: 'Nick Raven' } },
];

describe('tournamentView (S10.136)', () => {
  const games = [
    game(1, 'a', 'b', 3, 1),
    game(2, 'b', 'a', 2, 2),
    game(3, 'c', 'a', 0, 1),
    game(4, 'b', 'c', 5, 4, 'draft'),
  ];

  it('the table of the season from the games: W–D–L, unplayed pairs, closed X of Y', () => {
    const v = tournamentView({
      games,
      recentCaptains: ['r'],
      players,
      current: false,
    });
    expect(v.rows.map(r => r.name)).toEqual(['Falcon', 'Wolf', 'Lynx']);
    expect(v.rows[0].cells.map(c => [c.text, c.tone])).toEqual([
      ['—', 'self'],
      ['1–1–0', 'lead'],
      ['1–0–0', 'lead'],
    ]);
    expect(v.rows[1].cells[2]).toEqual({
      text: '·',
      sub: '',
      label: 'Wolf and Lynx have not met',
      tone: 'none',
      edge: 0,
    });
    // the design of the matrix (S10.136): the games under the record, the fill by the lead
    const [, wolf, lynx] = v.rows[0].cells;
    expect([wolf.sub, wolf.edge]).toEqual(['2 games', 0.5]);
    expect([lynx.sub, lynx.edge]).toEqual(['1 game', 1]);
    expect(v.rows[2].cells[0].edge).toBe(0);
    expect(v.rows[2].cells[0].tone).toBe('trail');
    expect([v.closed, v.total]).toEqual([2, 3]);
    // a past season: no recent captains, no suggestions
    expect(v.pairs).toEqual([]);
  });

  it('each pair that met is named once, the higher in the standings first (S10.190)', () => {
    const v = tournamentView({
      games,
      recentCaptains: ['r'],
      players,
      current: true,
    });
    expect(v.met.map(m => `${m.a} ${m.text} ${m.b}`)).toEqual([
      'Falcon 1–1–0 Wolf',
      'Falcon 1–0–0 Lynx',
    ]);
    expect(v.met[0]).toMatchObject({ aId: 'a', bId: 'b', sub: '2 games' });
    // The suggestions carry the ids: the page finds the number and the record by them
    expect(v.pairs[0].firstId).toMatch(/^[abcr]$/);
  });

  it('the bracket "if the regular stage ended today": the final of the two best', () => {
    const v = tournamentView({
      games,
      recentCaptains: [],
      players,
      current: false,
    });
    expect(v.bracket.map(r => r.name)).toEqual(['Final']);
    expect(v.bracket[0].matches[0]).toMatchObject({
      a: { name: 'Falcon', seed: 1, won: false },
      b: { name: 'Wolf', seed: 2 },
      score: '',
    });
    expect(v.champion).toBeNull();
  });

  it('the season that goes on: the calendar pairs first, unknown names reported', () => {
    const v = tournamentView({
      games,
      recentCaptains: ['r'],
      players,
      current: true,
      calendar: [
        { number: 1, first: 'a', second: 'b' },
        { number: 2, first: 'r', second: 'c' },
      ],
      unknown: ['Ghost'],
    });
    expect(v.rows.map(r => r.name)).toContain('Raven');
    expect(v.pairs[0]).toMatchObject({ calendar: 2 });
    expect(v.pairs[0].reason).toMatch(/^Calendar game 2/);
    expect(v.pairs.length).toBeLessThanOrEqual(5);
    expect(v.unknown).toEqual(['Ghost']);
    expect(v.stage).toBe('regular');
  });
});

describe('tournamentView with entrants (S10.138)', () => {
  it('only the entrants: their games, N(k), and two captains have no play-off', () => {
    const v = tournamentView({
      games: [game(1, 'a', 'b', 3, 1), game(2, 'a', 'c', 1, 0)],
      recentCaptains: ['r'],
      players,
      current: true,
      entrants: ['a', 'b'],
    });
    expect(v.rows.map(r => r.name)).toEqual(['Falcon', 'Wolf']);
    expect(v.regularGames).toBe(45);
    expect(v.regularPlayed).toBe(1);
    expect(v.entrants).toBe(2);
    expect(v.playoffSize).toBe(0);
    expect(v.bracket).toEqual([]);
  });

  it('three entrants: N = 45 and a final of the best two', () => {
    const v = tournamentView({
      games: [game(1, 'a', 'b', 3, 1)],
      recentCaptains: [],
      players,
      current: true,
      entrants: ['a', 'b', 'c'],
    });
    expect(v.regularGames).toBe(45);
    expect(v.playoffSize).toBe(2);
    expect(v.rows).toHaveLength(3);
  });
});

describe('the tournament in the language of the page (S10.212)', () => {
  afterEach(() => showLanguage('en'));

  it.each([
    [
      'ru',
      '1 матч',
      'Falcon — Wolf: победы 1, ничьи 0, поражения 0',
      'Wolf и Lynx ещё не встречались',
      'Полуфиналы',
    ],
    [
      'lv',
      '1 spēle',
      'Falcon pret Wolf: uzvaras – 1, neizšķirti – 0, zaudējumi – 0',
      'Wolf un Lynx vēl nav tikušies',
      'Pusfināli',
    ],
  ] as const)('%s', async (language, sub, label, notMet, round) => {
    showLanguage(language);
    await loadTexts(language);
    const v = tournamentView({
      games: [game(1, 'a', 'b', 3, 1), game(2, 'a', 'c', 2, 1)],
      recentCaptains: [],
      players,
      current: false,
    });
    const cells = v.rows.flatMap(x => x.cells);
    expect(cells.find(c => c.label === label)?.sub).toBe(sub);
    expect(cells.map(c => c.label)).toContain(notMet);
    expect(roundName('Semifinals')).toBe(round);
  });
});
