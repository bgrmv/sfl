import { EnumGameStatus, EnumPlayerPosition } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';

import { validateGameRules } from './game-rules';

const teams = [
  { id: 't1', name: 'White' },
  { id: 't2', name: 'Red' },
];

const row = (
  playerId: string,
  teamId: string,
  overrides: Record<string, unknown> = {},
) => ({
  playerId,
  teamId,
  isCaptain: false,
  position: EnumPlayerPosition.Midfielder as EnumPlayerPosition | null,
  playerData: {
    displayName: `Nick ${playerId}`,
  },
  ...overrides,
});

const good = [
  row('p1', 't1', { isCaptain: true }),
  row('p2', 't2', { isCaptain: true }),
];

describe('validateGameRules (the rules of the server, as form messages)', () => {
  it('a good game has no errors', () => {
    expect(
      validateGameRules({
        status: EnumGameStatus.Published,
        halfTimeAfter: 0,
        teams,
        statistics: good,
      }).size,
    ).toBe(0);
  });

  it('names the team that has no captain', () => {
    const errors = validateGameRules({
      status: EnumGameStatus.Draft,
      teams,
      statistics: [row('p1', 't1', { isCaptain: true }), row('p2', 't2')],
    });

    expect([...errors.values()]).toEqual([
      'Team Red needs exactly one captain',
    ]);
  });

  it('names the team that has two captains', () => {
    const errors = validateGameRules({
      status: EnumGameStatus.Draft,
      teams,
      statistics: [...good, row('p3', 't1', { isCaptain: true })],
    });

    expect([...errors.values()]).toEqual([
      'Team White needs exactly one captain',
    ]);
  });

  it('a team without players is not reported twice', () => {
    const errors = validateGameRules({
      status: EnumGameStatus.Draft,
      teams,
      statistics: [row('p1', 't1', { isCaptain: true })],
    });

    expect(errors.size).toBe(0);
  });

  it('a published game before S26/27 needs no positions: there were none (S10.127)', () => {
    const errors = validateGameRules({
      status: EnumGameStatus.Published,
      season: 2026,
      halfTimeAfter: 0,
      teams,
      statistics: [
        ...good,
        row('p3', 't1', { position: null }),
        row('p4', 't2', { position: null }),
      ],
    });

    expect(errors.size).toBe(0);
  });

  it('names the team and the half without exactly one goalkeeper from S26/27 (P-10, S10.130)', () => {
    const half = (position: EnumPlayerPosition) => ({
      position,
      positionDetail: null,
    });
    const { Goalkeeper: GK, Defender: DEF } = EnumPlayerPosition;
    const errors = validateGameRules({
      status: EnumGameStatus.Published,
      season: 2027,
      halfTimeAfter: 0,
      events: [],
      teams,
      statistics: [
        row('p1', 't1', { isCaptain: true, halves: [half(GK), half(DEF)] }),
        row('p2', 't2', { isCaptain: true, halves: [half(GK), half(GK)] }),
        row('p3', 't2', { halves: [half(GK), half(DEF)] }),
      ],
    });
    expect(errors.get('P-10:t1:2')).toBe(
      'Team White has no goalkeeper in the 2nd half: one per team in each half',
    );
    expect(errors.get('P-10:t2:1')).toBe(
      'Team Red has 2 goalkeepers in the 1st half: one per team in each half',
    );
    expect(errors.size).toBe(2);
  });

  it('a draft and a new game may have players without a position', () => {
    for (const status of [EnumGameStatus.Draft, EnumGameStatus.New]) {
      expect(
        validateGameRules({
          status,
          teams,
          statistics: [...good, row('p3', 't1', { position: null })],
        }).size,
      ).toBe(0);
    }
  });

  it('the same game becomes valid when it is turned back into a draft', () => {
    const statistics = [...good, row('p3', 't1', { position: null })];

    // From S26/27 a published game needs the halves and their positions
    expect(
      validateGameRules({
        status: EnumGameStatus.Published,
        season: 2027,
        teams,
        statistics,
      }).size,
    ).toBeGreaterThan(0);
    expect(
      validateGameRules({ status: EnumGameStatus.Draft, teams, statistics })
        .size,
    ).toBe(0);
  });
});
