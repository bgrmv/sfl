// The first and the winning goal credited to the player who scored it (GLOSSARY: «Первый гол»,
// «Победный гол», S10.97). An own goal is nobody's credit. Counters only: no points yet.
import { describe, expect, it } from 'vitest';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
} from './game-metadata.js';
import { compareMetadata } from './metadata-compare.js';
import {
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
  METADATA_DEFAULT,
} from './metadata.js';
import { accumulatePlayerCareerMetadata } from './player-career-metadata.js';
import { accumulatePlayerSeasonMetadata } from './player-season-metadata.js';

const W = 'white';
const R = 'red';
const row = (playerId: string, teamId: string, extra: object = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByOwn: 0,
  goalsByPenalty: 0,
  assists: 0,
  isMVP: false,
  isDual: false,
  isCaptain: false,
  position: null,
  positionDetail: null,
  ...extra,
});
const ev = (
  kind: 'goal' | 'head' | 'penalty' | 'own',
  teamId: string,
  authorId: string,
) => ({ kind, teamId, authorId, assistIds: [] });

const withMeta = <G extends Parameters<typeof calculateGameMetadata>[0]>(
  g: G,
) => ({ ...g, metadata: calculateGameMetadata(g) });
const result = (id: string, g: ReturnType<typeof withMeta>) =>
  calculatePlayerGameResultMetadata(id, g as never);

describe('first and winning goal of a player (S10.97)', () => {
  it('credits the scorer of the first goal and of the winning goal', () => {
    // a 1:0, b 2:0, x 2:1 — white wins 2:1, the goal of b is the winning one
    const g = withMeta({
      teams: [{ id: W }, { id: R }],
      statistics: [
        row('a', W, { isCaptain: true, goalsByFoot: 1 }),
        row('b', W, { goalsByFoot: 1 }),
        row('x', R, { isCaptain: true, goalsByFoot: 1 }),
      ],
      events: [ev('goal', W, 'a'), ev('goal', W, 'b'), ev('goal', R, 'x')],
    });
    expect(result('a', g)).toMatchObject({ totalFirstGoals: 1 });
    expect(result('a', g).totalWinningGoals).toBeUndefined();
    expect(result('b', g)).toMatchObject({ totalWinningGoals: 1 });
    expect(result('x', g).totalFirstGoals).toBeUndefined();
  });

  it('one goal can be both; an own goal is nobody’s; no order gives no credit', () => {
    const both = withMeta({
      teams: [{ id: W }, { id: R }],
      statistics: [
        row('a', W, { isCaptain: true, goalsByFoot: 1 }),
        row('x', R, { isCaptain: true }),
      ],
      events: [ev('goal', W, 'a')],
    });
    expect(result('a', both)).toMatchObject({
      totalFirstGoals: 1,
      totalWinningGoals: 1,
    });

    // x scores into own net: the goal counts for white, but nobody gets the credit
    const own = withMeta({
      teams: [{ id: W }, { id: R }],
      statistics: [
        row('a', W, { isCaptain: true }),
        row('x', R, { isCaptain: true, goalsByOwn: 1 }),
      ],
      events: [ev('own', W, 'x')],
    });
    expect(result('x', own).totalFirstGoals).toBeUndefined();
    expect(result('x', own).totalWinningGoals).toBeUndefined();

    const noOrder = withMeta({
      teams: [{ id: W }, { id: R }],
      statistics: [
        row('a', W, { isCaptain: true, goalsByFoot: 1 }),
        row('x', R, { isCaptain: true }),
      ],
    });
    expect(result('a', noOrder).totalFirstGoals).toBeUndefined();
  });

  it('a season and a career count them; a record stored before counts from zero', () => {
    const played = {
      ...METADATA_BY_GAME_DEFAULT,
      ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
      asFirstDraft: true,
      totalFirstGoals: 1,
      totalWinningGoals: 1,
    } as never;
    const gameOf = (id: string) =>
      ({
        id,
        metadata: {
          scoreFirstDraft: 1,
          scoreSecondDraft: 0,
          captainFirstDraft: 'a',
          captainSecondDraft: 'b',
        },
      }) as never;
    const old = { ...METADATA_DEFAULT } as Record<string, unknown>;
    delete old.totalFirstGoals;
    delete old.totalWinningGoals;

    let season = accumulatePlayerSeasonMetadata(
      old as never,
      played,
      gameOf('g1'),
    );
    season = accumulatePlayerSeasonMetadata(
      season,
      {
        ...METADATA_BY_GAME_DEFAULT,
        ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
        asFirstDraft: true,
      } as never,
      gameOf('g2'),
    );
    expect(season).toMatchObject({ totalFirstGoals: 1, totalWinningGoals: 1 });
    expect(accumulatePlayerCareerMetadata(old as never, season)).toMatchObject({
      totalFirstGoals: 1,
      totalWinningGoals: 1,
    });

    expect(compareMetadata(old, METADATA_DEFAULT)).toEqual([]);
  });

  it('gives no points in either system: points for them are blocked until the owner decides', () => {
    const base = {
      ...METADATA_BY_GAME_DEFAULT,
      ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
      asFirstDraft: true,
      totalGoals: 1,
      totalGoalsByFoot: 1,
    };
    const gameOf = {
      id: 'g',
      metadata: {
        scoreFirstDraft: 1,
        scoreSecondDraft: 0,
        captainFirstDraft: 'a',
        captainSecondDraft: 'b',
      },
    } as never;
    const plain = accumulatePlayerSeasonMetadata(
      METADATA_DEFAULT,
      base as never,
      gameOf,
    );
    const credited = accumulatePlayerSeasonMetadata(
      METADATA_DEFAULT,
      { ...base, totalFirstGoals: 1, totalWinningGoals: 1 } as never,
      gameOf,
    );
    expect(credited.ancientRatingSystem).toEqual(plain.ancientRatingSystem);
    expect(credited.positionalRatingSystem).toEqual(
      plain.positionalRatingSystem,
    );
  });
});
