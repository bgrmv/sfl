// MVP medals from the season S26/27 (GLOSSARY: MVP, S10.101): gold, silver, bronze. For now
// any medal is an MVP; the medals are counted apart for a formula that will weigh the place.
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
const game = {
  teams: [{ id: W }, { id: R }],
  statistics: [
    row('gold', W, { isCaptain: true, isMVP: true, mvpPlace: 1 }),
    row('silver', R, { isCaptain: true, mvpPlace: 2 }),
    row('bronze', W, { isMVP: true, mvpPlace: 3 }),
    row('old-style', R, { isMVP: true }),
    row('plain', R),
  ],
};

describe('MVP medals (S10.101)', () => {
  it('a medal is an MVP; the game lists who got which medal', () => {
    const m = calculateGameMetadata(game);
    expect(m.mvpListIds).toEqual(['gold', 'silver', 'bronze', 'old-style']);
    expect(m.mvpGoldIds).toEqual(['gold']);
    expect(m.mvpSilverIds).toEqual(['silver']);
    expect(m.mvpBronzeIds).toEqual(['bronze']);
  });

  it('the player of the game knows the place of the medal', () => {
    const g = { ...game, metadata: calculateGameMetadata(game) };
    expect(
      calculatePlayerGameResultMetadata('silver', g as never),
    ).toMatchObject({ isMvp: true, mvpPlace: 2 });
    expect(
      calculatePlayerGameResultMetadata('old-style', g as never),
    ).toMatchObject({ isMvp: true, mvpPlace: null });
  });

  it('a season counts each medal apart and every medal as an MVP', () => {
    const played = (mvpPlace: 1 | 2 | 3 | null) =>
      ({
        ...METADATA_BY_GAME_DEFAULT,
        ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
        asFirstDraft: true,
        isMvp: mvpPlace !== null,
        mvpPlace,
      }) as never;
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
    let season = accumulatePlayerSeasonMetadata(
      METADATA_DEFAULT,
      played(1),
      gameOf('g1'),
    );
    season = accumulatePlayerSeasonMetadata(season, played(1), gameOf('g2'));
    season = accumulatePlayerSeasonMetadata(season, played(3), gameOf('g3'));

    expect(season).toMatchObject({
      totalMvp: 3,
      totalMvpGold: 2,
      totalMvpSilver: 0,
      totalMvpBronze: 1,
    });
  });

  it('a stored season saved before the medals counts them from zero', () => {
    const old = { ...METADATA_DEFAULT } as Record<string, unknown>;
    delete old.totalMvpGold;
    delete old.totalMvpSilver;
    delete old.totalMvpBronze;
    const played = {
      ...METADATA_BY_GAME_DEFAULT,
      ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
      asFirstDraft: true,
      isMvp: true,
      mvpPlace: 2,
    } as never;
    const season = accumulatePlayerSeasonMetadata(old as never, played, {
      id: 'g',
      metadata: {
        scoreFirstDraft: 0,
        scoreSecondDraft: 0,
        captainFirstDraft: 'a',
        captainSecondDraft: 'b',
      },
    } as never);
    expect(season.totalMvpSilver).toBe(1);
    expect(
      accumulatePlayerCareerMetadata(old as never, season).totalMvpSilver,
    ).toBe(1);
  });

  it('the check of the statistics reads a counter missing in a stored record as zero', () => {
    const stored = { ...METADATA_DEFAULT } as Record<string, unknown>;
    delete stored.totalMvpGold;
    expect(compareMetadata(stored, METADATA_DEFAULT)).toEqual([]);
    expect(
      compareMetadata(stored, { ...METADATA_DEFAULT, totalMvpGold: 1 }),
    ).toHaveLength(1);
  });
});
