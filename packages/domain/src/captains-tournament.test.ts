import { describe, expect, it } from 'vitest';
import {
  TOURNAMENT_MAX_CAPTAINS,
  canJoinTournament,
  regularStageGames,
  tournamentInput,
  tournamentSetup,
  captainStandings,
  captainsMeetings,
  captainsPool,
  captainsRoundRobin,
  captainsTournament,
  pairMeetings,
  planRegularStage,
  roundRobinCell,
  suggestCaptainPairs,
  tournamentGames,
  type TournamentGame,
} from './captains-tournament.js';

const game = (
  number: number,
  first: string,
  second: string,
  scoreFirst = 1,
  scoreSecond = 0,
): TournamentGame => ({ number, first, second, scoreFirst, scoreSecond });

/** A season played by the first suggestion every Saturday; the first draft wins. */
function playSeason(
  pool: string[],
  weeks: number,
  absent: (n: number) => string[] = () => [],
) {
  const games: TournamentGame[] = [];
  for (let n = 1; n <= weeks; n++) {
    const [s] = suggestCaptainPairs(games, pool, absent(n));
    if (!s) continue;
    games.push(game(n, s.first, s.second, n % 3, 1));
  }
  return games;
}

describe('tournamentGames', () => {
  it('keeps published games with both captains, in game order', () => {
    const meta = (a: string, b: string) => ({
      captainFirstDraft: a,
      captainSecondDraft: b,
      scoreFirstDraft: 3,
      scoreSecondDraft: 2,
    });
    expect(
      tournamentGames([
        { status: 'published', number: 2, metadata: meta('a', 'b') },
        { status: 'draft', number: 3, metadata: meta('a', 'c') },
        { status: 'published', number: 1, metadata: meta('c', 'd') },
        { status: 'published', number: 4, metadata: null },
        { status: 'published', number: 5, metadata: meta('a', '') },
      ]),
    ).toEqual([game(1, 'c', 'd', 3, 2), game(2, 'a', 'b', 3, 2)]);
  });
});

describe('captainsPool', () => {
  it('captains of the games first, then the recent captains, once each', () => {
    expect(
      captainsPool([game(1, 'a', 'b'), game(2, 'b', 'c')], ['d', 'a']),
    ).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('captainsMeetings (moved from the client)', () => {
  it('counts the shared captained games from the side of the first one', () => {
    const a = {
      captainedGamesIds: ['g1', 'g2', 'g3', 'g4'],
      gamesIds: ['g1', 'g2', 'g3', 'g4', 'g5'],
      outcomes: ['W', 'L', 'D', 'W', 'W'],
    };
    expect(
      captainsMeetings(a, { captainedGamesIds: ['g1', 'g2', 'g3', 'g9'] }),
    ).toEqual({
      games: 3,
      aWins: 1,
      draws: 1,
      bWins: 1,
    });
    expect(captainsMeetings(a, { captainedGamesIds: [] }).games).toBe(0);
  });
});

describe('pairMeetings and the round robin', () => {
  const games = [
    game(1, 'a', 'b', 3, 1),
    game(2, 'b', 'a', 2, 2),
    game(3, 'a', 'c', 0, 1),
    game(4, 'b', 'a', 5, 0),
  ];

  it('pairMeetings: W–D–L by the score, from the side of a', () => {
    expect(pairMeetings(games, 'a', 'b')).toEqual({
      games: 3,
      aWins: 1,
      draws: 1,
      bWins: 1,
    });
    expect(pairMeetings(games, 'b', 'c').games).toBe(0);
  });

  it('every pair of the pool, closed X of Y, the unplayed pairs', () => {
    const t = captainsRoundRobin(games, ['a', 'b', 'c', 'd']);
    expect(t.total).toBe(6);
    expect(t.closed).toBe(2);
    expect(t.unplayed).toEqual([
      ['a', 'd'],
      ['b', 'c'],
      ['b', 'd'],
      ['c', 'd'],
    ]);
    expect(roundRobinCell(t, 'c', 'a')).toEqual({
      games: 1,
      aWins: 1,
      draws: 0,
      bWins: 0,
    });
  });

  it('only the regular stage counts; a captain of a game outside the pool joins it', () => {
    const t = captainsRoundRobin(games, ['a'], { regularGames: 2 });
    expect(t.pool).toEqual(['a', 'b']);
    expect(roundRobinCell(t, 'a', 'b')).toEqual({
      games: 2,
      aWins: 1,
      draws: 1,
      bWins: 0,
    });
  });
});

describe('captainStandings', () => {
  it('by win rate; fewer than 5 games go after the rest', () => {
    const games = [
      ...Array.from({ length: 5 }, (_, i) =>
        game(i + 1, 'a', 'b', i < 3 ? 1 : 0, i < 3 ? 0 : 1),
      ),
      game(6, 'c', 'b', 4, 0),
    ];
    expect(captainStandings(games).map(s => [s.id, s.rate, s.few])).toEqual([
      ['a', 60, false],
      ['b', 33, false],
      ['c', 100, true],
    ]);
  });
});

describe('suggestCaptainPairs', () => {
  it('unplayed pairs first, up to 5, roles alternate', () => {
    const games = [game(1, 'a', 'b'), game(2, 'c', 'd')];
    const s = suggestCaptainPairs(games, ['a', 'b', 'c', 'd', 'e', 'f'], [], {
      plan: false,
    });
    expect(s).toHaveLength(5);
    expect(s.every(p => p.meetings === 0)).toBe(true);
    // e and f never played: the pair of the two with the fewest games together goes first
    expect([s[0].first, s[0].second].sort()).toEqual(['e', 'f']);
    // b was second, a was first: b goes first against a fresh captain, a goes second
    const be = s.find(
      p =>
        [p.first, p.second].includes('b') && [p.first, p.second].includes('e'),
    );
    expect(be?.first ?? 'b').toBe('b');
  });

  it('without the plan: fewer games together, then who waits longer', () => {
    const games = [game(1, 'a', 'b'), game(2, 'c', 'd'), game(3, 'b', 'c')];
    // unplayed: a–d (1+1 games), a–c (1+2, waits since 1), b–d (2+1, waits since 2);
    // met once: a–b (3 games, since 1), c–d (3, since 2), b–c (4)
    const s = suggestCaptainPairs(games, ['a', 'b', 'c', 'd'], [], {
      plan: false,
    });
    expect(s.map(p => [p.first, p.second].sort())).toEqual([
      ['a', 'd'],
      ['a', 'c'],
      ['b', 'd'],
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(s.map(p => p.waitingSince)).toEqual([1, 1, 2, 1, 2]);
    expect(s.some(p => p.planned)).toBe(false);
  });

  it('who did not come is left out', () => {
    const s = suggestCaptainPairs([], ['a', 'b', 'c'], ['a']);
    expect(s.map(p => [p.first, p.second].sort())).toEqual([['b', 'c']]);
  });

  it('both were second: fewer first drafts goes first, the alternation is marked broken', () => {
    const games = [
      game(1, 'x', 'a'),
      game(2, 'x', 'b'),
      game(3, 'b', 'y'),
      game(4, 'y', 'b'),
    ];
    // a: second once; b: first once, second last; both want first
    const [s] = suggestCaptainPairs(games, ['a', 'b'], ['x', 'y'], {
      plan: false,
    });
    expect(s).toMatchObject({ first: 'a', second: 'b', rolesBroken: true });
  });

  it('a season of 9 captains: every pair met, 10 games each at N = 45, roles alternate', () => {
    const pool = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'];
    const games = playSeason(pool, 45);
    expect(games).toHaveLength(45);
    expect(captainsRoundRobin(games, pool).closed).toBe(36);
    for (const id of pool) {
      const mine = games.filter(g => g.first === id || g.second === id);
      expect(mine, id).toHaveLength(10);
      const roles = mine.map(g => (g.first === id ? 'F' : 'S')).join('');
      expect(roles, `${id} ${roles}`).not.toMatch(/FF|SS/);
    }
  });
});

describe('planRegularStage', () => {
  const pool = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const roleString = (games: [string, string][], id: string) =>
    games
      .filter(g => g.includes(id))
      .map(g => (g[0] === id ? 'F' : 'S'))
      .join('');

  it('plans the rest of the regular stage: every pair, the same share of games, no draft twice', () => {
    const plan = planRegularStage([], pool, [], { regularGames: 15 });
    expect(plan).toHaveLength(15);
    const pairs = new Set(plan!.map(g => [...g].sort().join('-')));
    expect(pairs.size).toBe(15);
    for (const id of pool) {
      expect(plan!.filter(g => g.includes(id))).toHaveLength(5);
      expect(roleString(plan!, id)).not.toMatch(/FF|SS/);
    }
  });

  it('goes on from the games played, and who is away is not in the first game', () => {
    const played = [game(1, 'c1', 'c2'), game(2, 'c3', 'c4')];
    const plan = planRegularStage(played, pool, ['c5'], { regularGames: 15 })!;
    expect(plan).toHaveLength(13);
    expect(plan[0]).not.toContain('c5');
    const all: [string, string][] = [
      ...played.map(g => [g.first, g.second] as [string, string]),
      ...plan,
    ];
    for (const id of pool) expect(roleString(all, id)).not.toMatch(/FF|SS/);
  });

  it('nothing left after the regular stage; null when no plan can keep the drafts', () => {
    expect(
      planRegularStage([game(1, 'a', 'b')], ['a', 'b'], [], {
        regularGames: 1,
      }),
    ).toEqual([]);
    // c is away; a and b were both first last time, one of them would repeat it
    expect(
      planRegularStage(
        [game(1, 'a', 'c'), game(2, 'b', 'c')],
        ['a', 'b', 'c'],
        ['c'],
        { regularGames: 3 },
      ),
    ).toBeNull();
  });

  it('the first suggestion is the next game of the plan, marked, its drafts kept', () => {
    const [s, ...rest] = suggestCaptainPairs([game(1, 'c1', 'c2')], pool, [], {
      regularGames: 15,
    });
    expect(s).toMatchObject({ planned: true, rolesBroken: false });
    expect(rest.every(p => !p.planned)).toBe(true);
  });
});

describe('captainsTournament', () => {
  const pool = ['a', 'b', 'c', 'd'];
  // 6 games of the regular stage: a 3 wins, b 2, c 1, d 0
  const regular = [
    game(1, 'a', 'b', 2, 0),
    game(2, 'c', 'd', 1, 0),
    game(3, 'a', 'c', 1, 0),
    game(4, 'b', 'd', 3, 1),
    game(5, 'd', 'a', 0, 2),
    game(6, 'b', 'c', 2, 1),
  ];

  it('the regular stage until N games, with the bracket as if it ended today', () => {
    const t = captainsTournament(regular.slice(0, 5), pool, {
      regularGames: 6,
    });
    expect(t).toMatchObject({ stage: 'regular', regularPlayed: 5 });
    expect(t.playoff.rounds.map(r => r.name)).toEqual(['Semifinals', 'Final']);
    expect(t.playoff.rounds[0].matches.every(m => !m.game)).toBe(true);
  });

  it('then the play-off: 1–4 and 2–3, the winners in the final, the champion', () => {
    const semis = [game(7, 'd', 'a', 0, 1), game(8, 'b', 'c', 2, 2)];
    const t = captainsTournament([...regular, ...semis], pool, {
      regularGames: 6,
    });
    expect(t.stage).toBe('playoff');
    const [sf, final] = t.playoff.rounds;
    expect(sf.matches.map(m => [m.a, m.b, m.winner])).toEqual([
      ['a', 'd', 'a'],
      ['b', 'c', 'b'], // a draw sends the higher seed on
    ]);
    expect([final.matches[0].a, final.matches[0].b]).toEqual(['a', 'b']);
    const done = captainsTournament(
      [...regular, ...semis, game(9, 'b', 'a', 3, 1)],
      pool,
      {
        regularGames: 6,
      },
    );
    expect(done.stage).toBe('done');
    expect(done.playoff.champion).toBe('b');
  });

  it('in the play-off the suggestions are the open matches of the round', () => {
    const s = suggestCaptainPairs(regular, pool, [], { regularGames: 6 });
    expect(s.map(p => [p.first, p.second].sort())).toEqual([
      ['a', 'd'],
      ['b', 'c'],
    ]);
    expect(s.every(p => p.final)).toBe(true);
    expect(
      suggestCaptainPairs(regular, pool, ['d'], { regularGames: 6 }).map(p =>
        [p.first, p.second].sort(),
      ),
    ).toEqual([['b', 'c']]);
  });
});

describe('suggestCaptainPairs with a calendar', () => {
  const pool = ['a', 'b', 'c', 'd'];
  const calendar = [
    { number: 1, first: 'a', second: 'b' },
    { number: 2, first: 'c', second: 'd' },
    { number: 3, first: 'a', second: 'c' },
    { number: 4, first: 'b', second: 'd' },
    { number: 5, first: 'a', second: 'c' },
  ];

  it('the games left in the calendar go first, in its order, each pair once', () => {
    const s = suggestCaptainPairs([game(1, 'b', 'a')], pool, [], { calendar });
    expect(
      s.slice(0, 3).map(p => [p.calendar, [p.first, p.second].sort().join('')]),
    ).toEqual([
      [2, 'cd'],
      [3, 'ac'],
      [4, 'bd'],
    ]);
    // then the other pairs by the order of the suggestions
    expect(s[3].calendar).toBeNull();
    expect(s).toHaveLength(5);
  });

  it('who did not come skips his games of the calendar', () => {
    const s = suggestCaptainPairs([game(1, 'a', 'b')], pool, ['d'], {
      calendar,
    });
    expect(s[0]).toMatchObject({ calendar: 3 });
  });

  it('the drafts are ours: who was second goes first', () => {
    const [s] = suggestCaptainPairs(
      [game(1, 'a', 'b'), game(2, 'd', 'c')],
      pool,
      [],
      {
        calendar,
      },
    );
    // calendar game 3 says a first, but a was first last time and c second
    expect(s).toMatchObject({
      calendar: 3,
      first: 'c',
      second: 'a',
      rolesBroken: false,
    });
  });
});

describe('the entrants of the tournament (S10.138)', () => {
  it('N(k): the most games up to 45 with the same number for everybody', () => {
    const table = [2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => [k, regularStageGames(k), (2 * regularStageGames(k)) / k]);
    expect(table).toEqual([
      [2, 45, 45],
      [3, 45, 30],
      [4, 44, 22],
      [5, 45, 18],
      [6, 45, 15],
      [7, 42, 12],
      [8, 44, 11],
      [9, 45, 10],
      [10, 45, 9],
    ]);
    expect(regularStageGames(1)).toBe(0);
    expect(TOURNAMENT_MAX_CAPTAINS).toBe(10);
  });

  it('tournamentInput: only the games of two entrants, the entrants as the pool, N by their number', () => {
    const games = [game(1, 'a', 'b'), game(2, 'a', 'x'), game(3, 'b', 'c')];
    const input = tournamentInput(games, ['a', 'b', 'c', 'd']);
    expect(input.games.map(g => g.number)).toEqual([1, 3]);
    expect(input.pool).toEqual(['a', 'b', 'c', 'd']);
    expect(input.regularGames).toBe(44);
    // no entrants: the season as before
    expect(tournamentInput(games, [])).toEqual({ games, pool: [], regularGames: 45 });
  });

  it('two entrants: no play-off, the one with more wins is the champion', () => {
    const games = Array.from({ length: 4 }, (_, i) => game(i + 1, 'a', 'b', i < 3 ? 2 : 0, 1));
    const t = captainsTournament(games, ['a', 'b'], { regularGames: 4 });
    expect(t.playoff.rounds).toEqual([]);
    expect(t).toMatchObject({ stage: 'done', champion: 'a' });
    expect(captainsTournament(games.slice(0, 3), ['a', 'b'], { regularGames: 4 })).toMatchObject({
      stage: 'regular',
      champion: null,
    });
  });

  it('canJoinTournament: at most 10, and only while the pairs left fit the games left', () => {
    const ten = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10'];
    expect(canJoinTournament([], ten, 'c11')).toEqual({ ok: false, reason: 'full' });
    expect(canJoinTournament([], ten.slice(0, 9), 'c10')).toEqual({ ok: true });
    expect(canJoinTournament([], ten, 'c1')).toEqual({ ok: true });
    // 9 entrants played 10 games of distinct pairs: a 10th needs 45 − 10 = 35 pairs in 35 games
    const pairs: [string, string][] = [];
    for (let i = 0; i < 9 && pairs.length < 10; i++)
      for (let j = i + 1; j < 9 && pairs.length < 10; j++) pairs.push([ten[i], ten[j]]);
    const played = pairs.map(([a, b], i) => game(i + 1, a, b));
    expect(canJoinTournament(played, ten.slice(0, 9), 'c10')).toEqual({ ok: true });
    // one repeat among them: 36 pairs left, 35 games — too late
    const repeat = [...played.slice(0, 9), game(10, pairs[0][1], pairs[0][0])];
    expect(canJoinTournament(repeat, ten.slice(0, 9), 'c10')).toEqual({ ok: false, reason: 'late' });
  });
});

describe('tournamentSetup (S10.138)', () => {
  const g = (number: number, first: string, second: string) => ({
    number,
    first,
    second,
    firstScore: 1,
    secondScore: 0,
  });

  it('without entrants: the season, the recent captains, 45 games', () => {
    const setup = tournamentSetup({
      games: [g(1, 'a', 'b')],
      recentCaptains: ['c'],
    });
    expect(setup.regularGames).toBe(45);
    expect(setup.pool).toEqual(expect.arrayContaining(['a', 'b', 'c']));
  });

  it('with entrants: only their games and calendar, the pool in the calendar order, N(k)', () => {
    const setup = tournamentSetup({
      games: [g(1, 'a', 'b'), g(2, 'a', 'x')],
      entrants: ['a', 'b', 'c', 'd'],
      recentCaptains: ['x'],
      calendar: [
        { number: 2, first: 'x', second: 'c' },
        { number: 3, first: 'd', second: 'c' },
      ],
    });
    expect(setup.games.map(x => x.number)).toEqual([1]);
    expect(setup.calendar).toEqual([{ number: 3, first: 'd', second: 'c' }]);
    expect(setup.regularGames).toBe(regularStageGames(4));
    expect(setup.pool.slice(0, 2)).toEqual(['d', 'c']);
    expect([...setup.pool].sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});

