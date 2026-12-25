// The final score written down against the score of the table (GLOSSARY: «Сверка счёта», S10.85).
import { describe, expect, it } from 'vitest';

import { calculateGameMetadata, tableScore } from './game-metadata.js';
import { scoreMismatches } from './score-check.js';

const teams = [{ id: 'A' }, { id: 'B' }];
const row = (playerId: string, teamId: string, goals = {}) => ({
  playerId,
  teamId,
  isCaptain: true,
  isMVP: false,
  isDual: false,
  ...goals,
});
/** A 3 : 2 B: a header weighs 2, an own goal of B counts for A. */
const statistics = [
  row('a', 'A', { goalsByHead: 1 }),
  row('b', 'B', { goalsByFoot: 1, goalsByPenalty: 1, goalsByOwn: 1 }),
];

describe('scoreMismatches', () => {
  it('the same score has no mismatch', () => {
    expect(scoreMismatches({ teams, statistics, finalScore: [3, 2] })).toEqual(
      [],
    );
  });

  it('names the team that differs, the number of the table and the written one', () => {
    expect(scoreMismatches({ teams, statistics, finalScore: [3, 3] })).toEqual([
      { teamId: 'B', table: 2, written: 3 },
    ]);
  });

  it('nothing written, nothing to check; each team is checked alone', () => {
    for (const finalScore of [null, undefined])
      expect(scoreMismatches({ teams, statistics, finalScore })).toEqual([]);
    expect(
      scoreMismatches({ teams, statistics, finalScore: [null, 2] }),
    ).toEqual([]);
    expect(
      scoreMismatches({ teams, statistics, finalScore: [0, null] }),
    ).toEqual([{ teamId: 'A', table: 3, written: 0 }]);
  });

  it('the score of the table is the score of the game', () => {
    const m = calculateGameMetadata({ teams, statistics } as never);
    expect(tableScore({ teams, statistics })).toEqual([
      m.scoreFirstDraft,
      m.scoreSecondDraft,
    ]);
  });
});
