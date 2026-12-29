// Every example H-xx of docs/specs/halves.md is a test with the same number (S10.111):
// a whole game in, the points of the player line by line and in total, plus-minus and LR
// out, in both rating systems. The numbers are the ones of the table of the spec; a test
// below reads the table and fails when the two drift apart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  playerPointsBreakdown,
} from './game-metadata.js';
import { METADATA_DEFAULT } from './metadata.js';
import {
  EXAMPLES,
  gameOf,
  red,
  type Numbers,
  type Role,
} from './halves.fixtures.js';
import {
  accumulatePlayerSeasonMetadata,
  applyGame,
  revertGame,
} from './player-season-metadata.js';

const numbersOf = (system: {
  totalPoints: number;
  plusMinus: number;
  lastResult: number;
}): Numbers => [system.totalPoints, system.plusMinus, system.lastResult];

describe('Halves: examples of the spec, both systems', () => {
  for (const [id, example] of Object.entries(EXAMPLES)) {
    it(`${id} ${example.what}`, () => {
      const result = playerPointsBreakdown(gameOf(example), 'p');
      expect(numbersOf(result.ancient)).toEqual(example.ancient);
      expect(numbersOf(result.positional)).toEqual(example.positional);
      // The total is the sum of the lines
      for (const system of [result.ancient, result.positional]) {
        expect(system.lines.reduce((t, l) => t + l.points, 0)).toBe(
          system.totalPoints,
        );
      }
    });
  }

  it('H-10 the lines: goals and assists, then a half for each team', () => {
    const { positional, switchedTeam } = playerPointsBreakdown(
      gameOf(EXAMPLES['H-10']),
      'p',
    );
    expect(switchedTeam).toBe(true);
    expect(positional.lines).toMatchObject([
      { kind: 'goals', points: 1, assists: 1 },
      {
        kind: 'half',
        half: 1,
        teamId: 'red',
        role: 'DEF',
        outcome: 'won',
        score: [2, 0],
        points: 1.5,
      },
      {
        kind: 'half',
        half: 2,
        teamId: 'blue',
        role: 'MID',
        outcome: 'won',
        score: [1, 0],
        points: 1,
      },
    ]);
  });

  it('H-13 before S26/27 one line of the bonus for the whole game', () => {
    const { positional, byHalves } = playerPointsBreakdown(
      gameOf(EXAMPLES['H-13']),
      'p',
    );
    expect(byHalves).toBe(false);
    expect(positional.lines[1]).toEqual({
      kind: 'game',
      role: 'DEF',
      result: 'won',
      points: 3,
    });
  });
});

describe('Halves: the examples through the metadata and the season (S10.110)', () => {
  for (const [id, example] of Object.entries(EXAMPLES)) {
    it(`${id} a season of one game has the numbers of the example`, () => {
      const game = gameOf(example);
      const metadata = calculateGameMetadata(game);
      const input = calculatePlayerGameResultMetadata('p', {
        ...game,
        metadata,
      });
      const season = applyGame(METADATA_DEFAULT, input, { id: 'g', metadata });
      expect(numbersOf(season.ancientRatingSystem)).toEqual(example.ancient);
      // No positional system before S26/27 (S10.127): the season has no block at all (S10.133)
      const hasPositional = (example.season ?? 2027) >= 2027;
      if (hasPositional)
        expect(numbersOf(season.positionalRatingSystem!)).toEqual(
          example.positional,
        );
      else expect(season).not.toHaveProperty('positionalRatingSystem');
      // A revoke returns the season to nothing
      const back = revertGame(season, input, { id: 'g', metadata });
      if (hasPositional)
        expect(numbersOf(back.positionalRatingSystem!)).toEqual([0, 0, 0]);
      else expect(back).not.toHaveProperty('positionalRatingSystem');
      expect(numbersOf(back.ancientRatingSystem)).toEqual([0, 0, 0]);
    });
  }
});

describe('Halves: properties', () => {
  const all = Object.values(EXAMPLES).map(e =>
    playerPointsBreakdown(gameOf(e), 'p'),
  );

  it('points are multiples of 0.25', () => {
    for (const r of all) {
      expect(Number.isInteger(r.positional.totalPoints * 4)).toBe(true);
      expect(Number.isInteger(r.positional.lastResult * 4)).toBe(true);
    }
  });

  it('a whole game in one role gives the full bonus of the role', () => {
    for (const role of ['GK', 'DEF', 'MID', 'FWD'] as Role[]) {
      const byHalves = playerPointsBreakdown(
        gameOf({ ...EXAMPLES['H-02'], rows: red([role, role]) }),
        'p',
      );
      const old = playerPointsBreakdown(
        gameOf({ ...EXAMPLES['H-02'], rows: red([role, role]), season: 2026 }),
        'p',
      );
      expect(byHalves.positional.totalPoints).toBe(old.positional.totalPoints);
    }
  });

  it('ANCIENT does not depend on the halves', () => {
    const changed = playerPointsBreakdown(
      gameOf({ ...EXAMPLES['H-01'], rows: red(['GK', null], 1) }),
      'p',
    );
    const plain = playerPointsBreakdown(gameOf(EXAMPLES['H-01']), 'p');
    expect(changed.ancient).toEqual(plain.ancient);
  });

  it('a draw is not in LR, the bonus of the role neither', () => {
    const draw = playerPointsBreakdown(gameOf(EXAMPLES['H-03']), 'p');
    expect(draw.positional.lastResult).toBe(0);
    const won = playerPointsBreakdown(gameOf(EXAMPLES['H-01']), 'p');
    expect(won.positional.lastResult).toBe(1);
  });

  it('the half of the injury gives 0 in the bonus, ± and LR of POSITIONAL', () => {
    const r = playerPointsBreakdown(gameOf(EXAMPLES['H-06']), 'p');
    const injured = r.positional.lines.find(
      l => l.kind === 'half' && l.half === 2,
    );
    expect(injured).toMatchObject({ outcome: 'injured', points: 0 });
    expect(r.positional.plusMinus).toBe(1);
  });
});

// The table of the spec and these fixtures must not drift apart
describe('Halves: the fixtures are the table of the spec', () => {
  const spec = readFileSync(
    join(__dirname, '..', '..', '..', 'docs', 'specs', 'halves.md'),
    'utf8',
  );
  const num = (text: string) =>
    Number(
      text.replace(/[*⚠]/g, '').replace('−', '-').replace(',', '.').trim(),
    );
  const rows = [...spec.matchAll(/^\| (H-\d\d) \|([^\n]+)$/gm)].map(m => {
    const cells = m[2].split('|').map(c => c.trim());
    const [, , ancient, positionalPoints, positionalRest, outcomes] = cells;
    const total = positionalPoints.split('=').pop()!;
    return {
      id: m[1],
      outcomes: outcomes
        .split('/')
        .map(o => (o.trim() === 'Травма' ? 'I' : o.trim())),
      ancient: ancient.split('/').map(num) as Numbers,
      positional: [
        num(total),
        ...positionalRest.split('/').map(num),
      ] as Numbers,
    };
  });

  it('has every example of the table', () => {
    expect(rows.map(r => r.id)).toEqual(Object.keys(EXAMPLES));
  });

  it.each(rows)('$id has the numbers of the table', row => {
    expect(EXAMPLES[row.id].ancient).toEqual(row.ancient);
    expect(EXAMPLES[row.id].positional).toEqual(row.positional);
    const r = playerPointsBreakdown(gameOf(EXAMPLES[row.id]), 'p');
    expect([r.ancient.outcome, r.positional.outcome]).toEqual(row.outcomes);
  });

  it('has no question to the owner left: every rule is decided (owner 2026-12-21)', () => {
    expect(spec).not.toMatch(/^\| (H|M)-\d\d \|.*\?{4}!{5}/m);
  });
});

// How the code counts now (the table «⚠ Как считается сейчас в коде», M-01…M-09)
describe('Halves: the metrics as the code counts them now', () => {
  it('M-01 without the order of the goals an assist before a goal by head is worth 1', () => {
    const game = gameOf(EXAMPLES['H-12']);
    const without = playerPointsBreakdown({ ...game, events: undefined }, 'p');
    // an assist 1 and a penalty 1; ANCIENT has no own goals
    expect(without.ancient.totalPoints).toBe(2);
  });

  it('M-02 fixed: a draw gives +0.5 in POSITIONAL in every game (S10.107)', () => {
    expect(
      playerPointsBreakdown(gameOf(EXAMPLES['H-14']), 'p').positional
        .totalPoints,
    ).toBe(0.5);
  });

  it('M-03 a row without a role gets no win or loss bonus, silently', () => {
    const game = gameOf({ ...EXAMPLES['H-13'], rows: red([null, null]) });
    const r = playerPointsBreakdown(game, 'p');
    expect(r.positional.totalPoints).toBe(r.ancient.totalPoints);
  });

  it('M-04 fixed: a transfer player gets the plus-minus of his own halves, in both systems (QA-01, QP-01)', () => {
    // H-10: +2 in the 1st half for Red, +1 in the 2nd for Blue
    const h10 = playerPointsBreakdown(gameOf(EXAMPLES['H-10']), 'p');
    expect([h10.ancient.plusMinus, h10.positional.plusMinus]).toEqual([3, 3]);
    // The example of the owner: 2:3 in the 1st half for Red, 3:4 in the 2nd for Blue
    const h16 = playerPointsBreakdown(gameOf(EXAMPLES['H-16']), 'p');
    expect([h16.ancient.plusMinus, h16.positional.plusMinus]).toEqual([-2, -2]);
    // Not the first draft any more: Red won 3:1, the halves are not known, 0
    const h17 = playerPointsBreakdown(gameOf(EXAMPLES['H-17']), 'p');
    expect([h17.ancient.plusMinus, h17.positional.plusMinus]).toEqual([0, 0]);
    expect(h17.unknownHalves).toBe(true);
  });

  it('M-04 the halves were always there: a transfer before S26/27 with his halves entered is counted by them', () => {
    const r = playerPointsBreakdown(gameOf(EXAMPLES['H-18']), 'p');
    expect(r.switchedTeam).toBe(true);
    expect(r.unknownHalves).toBe(false);
    expect(r.positional.lines.map(l => l.kind)).toEqual([
      'goals',
      'half',
      'half',
    ]);
  });

  it('M-04 a transfer is counted the same in both systems, but for the bonus (QP-01)', () => {
    for (const id of ['H-10', 'H-11', 'H-16', 'H-17', 'H-18']) {
      const r = playerPointsBreakdown(gameOf(EXAMPLES[id]), 'p');
      expect([r.ancient.plusMinus, r.ancient.lastResult]).toEqual([
        r.positional.plusMinus,
        r.positional.lastResult,
      ]);
    }
  });

  it('QA-02 decided: ANCIENT has no bonus, the result gives no points', () => {
    for (const example of Object.values(EXAMPLES)) {
      const r = playerPointsBreakdown(gameOf(example), 'p');
      expect(r.ancient.lines.map(l => l.kind)).toEqual(['goals']);
    }
  });

  it('M-05 fixed: the systems have their own plus-minus and LR (S10.110)', () => {
    const r = playerPointsBreakdown(gameOf(EXAMPLES['H-06']), 'p');
    expect([r.ancient.plusMinus, r.positional.plusMinus]).toEqual([2, 1]);
    expect([r.ancient.lastResult, r.positional.lastResult]).toEqual([1, 0.5]);
  });

  it('M-06 fixed in POSITIONAL from S26/27: plus-minus only for the halves played (S10.104)', () => {
    const r = playerPointsBreakdown(gameOf(EXAMPLES['H-09']), 'p');
    expect(r.positional.plusMinus).toBe(0);
    expect(r.ancient.plusMinus).toBe(-2);
  });

  it('M-07 LR is +1 / −1 / 0 by the result; a transfer gets ±0.5 a half, 0 when his halves are not known', () => {
    expect(
      playerPointsBreakdown(gameOf(EXAMPLES['H-10']), 'p').ancient.lastResult,
    ).toBe(1);
    expect(
      playerPointsBreakdown(gameOf(EXAMPLES['H-17']), 'p').ancient.lastResult,
    ).toBe(0);
  });

  // QP-02 decided (owner 2026-12-21, S10.116): the outcome of a game for a player, per system
  it.each([
    ['H-01', 'W', 'W'],
    ['H-03', 'D', 'D'],
    ['H-06', 'W', 'W'],
    ['H-07', 'L', 'I'],
    ['H-08', 'D', 'W'],
    ['H-09', 'L', 'D'],
    ['H-10', 'W', 'W'],
    ['H-11', 'L', 'L'],
    ['H-16', 'L', 'L'],
    ['H-17', '?', '?'],
    ['H-18', 'W', 'W'],
  ])('QP-02 %s: the outcome is %s in ANCIENT, %s in POSITIONAL', (id, a, p) => {
    const r = playerPointsBreakdown(gameOf(EXAMPLES[id]), 'p');
    expect([r.ancient.outcome, r.positional.outcome]).toEqual([a, p]);
  });

  it('QP-02 the outcome is the sign of the balance, but for an injury with no half finished', () => {
    for (const example of Object.values(EXAMPLES)) {
      const r = playerPointsBreakdown(gameOf(example), 'p');
      for (const system of [r.ancient, r.positional]) {
        if (system.outcome === 'I' || system.outcome === '?') continue;
        const sign = Math.sign(system.lastResult);
        expect(system.outcome).toBe(sign > 0 ? 'W' : sign < 0 ? 'L' : 'D');
      }
    }
  });

  it('QP-02 the season has the outcomes of each system: counts, form and streaks (S10.116)', () => {
    let season = METADATA_DEFAULT;
    const ids = ['H-07', 'H-08', 'H-10'];
    for (const id of ids) {
      const game = gameOf(EXAMPLES[id]);
      const metadata = calculateGameMetadata(game);
      const input = calculatePlayerGameResultMetadata('p', {
        ...game,
        metadata,
      });
      season = accumulatePlayerSeasonMetadata(season, input, { id, metadata });
    }
    expect(season.ancientRatingSystem.gamesOutcomes).toEqual(['L', 'D', 'W']);
    expect(season.positionalRatingSystem.gamesOutcomes).toEqual([
      'I',
      'W',
      'W',
    ]);
    expect(season.positionalRatingSystem).toMatchObject({
      totalWonGames: 2,
      totalDraws: 0,
      totalLostGames: 0,
      totalInjuries: 1,
      gamesMaxWinStreak: 2,
    });
    // The counters of the season itself are those of ANCIENT
    expect([
      season.totalWonGames,
      season.totalDraws,
      season.totalLostGames,
    ]).toEqual([1, 1, 1]);
  });

  it('M-08 a transfer whose halves are not entered has no outcome: no column (H-15)', () => {
    const game = gameOf(EXAMPLES['H-15']);
    const metadata = calculateGameMetadata(game);
    const input = calculatePlayerGameResultMetadata('p', { ...game, metadata });
    const season = applyGame(METADATA_DEFAULT, input, { id: 'g', metadata });
    expect([
      season.totalGames,
      season.totalWonGames,
      season.totalDraws,
      season.totalLostGames,
    ]).toEqual([1, 0, 0, 0]);
  });

  it('M-09 first and winning goals are counted, they give no points', () => {
    const game = gameOf(EXAMPLES['H-03']);
    const metadata = calculateGameMetadata(game);
    const input = calculatePlayerGameResultMetadata('p', { ...game, metadata });
    expect(input.totalFirstGoals).toBe(1);
    expect(input.ancient?.totalPoints).toBe(1);
  });

  it('M-10 the counters of the season are those of ANCIENT; POSITIONAL has its own outcomes (S10.116)', () => {
    // H-07: injured in the 1st half of a lost game, LR of POSITIONAL is 0 and still a loss
    const game = gameOf(EXAMPLES['H-07']);
    const metadata = calculateGameMetadata(game);
    const input = calculatePlayerGameResultMetadata('p', { ...game, metadata });
    const season = applyGame(METADATA_DEFAULT, input, { id: 'g', metadata });
    expect(season.positionalRatingSystem.lastResult).toBe(0);
    expect(season.totalLostGames).toBe(1);
  });

  it('M-11 fixed: the order of the goals is required from S26/27 (P-09, S10.114); a draft without it guesses nothing', () => {
    // H-06: the keeper played only the 1st half; without the order its score is not known
    const h06 = playerPointsBreakdown(
      { ...gameOf(EXAMPLES['H-06']), events: undefined },
      'p',
    );
    expect(h06.positional.plusMinus).toBe(0);
    expect(h06.unknownHalves).toBe(true);
    // The whole game for one team: the sum of the halves is the score of the game, exact
    const h01 = playerPointsBreakdown(
      { ...gameOf(EXAMPLES['H-01']), events: undefined },
      'p',
    );
    expect(h01.positional.plusMinus).toBe(2);
    expect(h01.unknownHalves).toBe(false);
    // A transfer without the order: no result, no bonus, no plus-minus
    const h10 = playerPointsBreakdown(
      { ...gameOf(EXAMPLES['H-10']), events: undefined },
      'p',
    );
    expect(numbersOf(h10.positional)).toEqual([1, 0, 0]);
    expect(h10.unknownHalves).toBe(true);
  });

  it('every example of the spec has its halves known', () => {
    for (const [id, example] of Object.entries(EXAMPLES)) {
      const known = !['H-15', 'H-17'].includes(id);
      expect(playerPointsBreakdown(gameOf(example), 'p').unknownHalves).toBe(
        !known,
      );
    }
  });
});

describe('The optional half-time before S26/27 (S10.225)', () => {
  it('changes nothing in a game without a transfer, wherever it stands', () => {
    const example = { ...EXAMPLES['H-04'], season: 2026 };
    const game = gameOf(example);
    const unknown = calculateGameMetadata({ ...game, halfTimeAfter: null });
    for (const halfTimeAfter of game.events!.map((_, i) => i + 1).concat(0)) {
      expect(calculateGameMetadata({ ...game, halfTimeAfter })).toEqual(
        unknown,
      );
    }
  });
});
