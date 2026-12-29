// Checks of the halves before a game S26/27 is published: docs/specs/halves.md, P-01…P-08.
import { describe, expect, it } from 'vitest';

import { EnumGameStatus, EnumPlayerPosition } from './enums.js';
import {
  HALVES_RULE_STEP,
  goalkeeperViolations,
  halvesOf,
  halvesViolations,
  startingPosition,
  type HalfPosition,
  type RowWithHalves,
  hasPositions,
} from './halves.js';
import { gameRuleViolations, playerStatisticSchema } from './schemas.js';

const { Goalkeeper: GK, Defender: DEF, Midfielder: MID } = EnumPlayerPosition;
const half = (position: EnumPlayerPosition | null): HalfPosition => ({
  position,
  positionDetail: null,
});
const row = (
  playerId: string,
  teamId: string,
  halves: (HalfPosition | null)[],
  injuredInHalf: 1 | 2 | null = null,
): RowWithHalves => ({ playerId, teamId, halves, injuredInHalf });

const fine = [
  row('a', 'red', [half(DEF), half(DEF)]),
  row('b', 'blue', [half(GK), half(MID)]),
];
const rulesOf = (
  statistics: RowWithHalves[],
  halfTimeAfter: number | null = 1,
  goals = 2,
  orderedGoals = goals,
) =>
  halvesViolations({ halfTimeAfter, goals, orderedGoals, statistics }).map(v =>
    v.playerId ? `${v.rule}:${v.playerId}` : v.rule,
  );

describe('Halves: a fine game', () => {
  it('has no violations, the cases of the table «Model» included', () => {
    expect(
      rulesOf([
        ...fine,
        row('c', 'red', [half(GK), half(GK)], 2),
        row('d', 'red', [half(GK), null], 2),
        row('e', 'red', [half(GK), null], 1),
        row('f', 'red', [half(DEF), null]),
        row('f', 'blue', [null, half(MID)]),
      ]),
    ).toEqual([]);
  });
});

describe('Halves: checks before the publication', () => {
  it('P-01 no half-time divider', () => {
    expect(rulesOf(fine, null)).toEqual(['P-01']);
  });

  it('P-02 the divider is after more goals than the game has', () => {
    expect(rulesOf(fine, 3, 2)).toEqual(['P-02']);
    expect(rulesOf(fine, 2, 2)).toEqual([]);
    expect(rulesOf(fine, 0, 0)).toEqual([]);
  });

  it('P-03 a half played without a position', () => {
    expect(rulesOf([row('a', 'red', [half(DEF), half(null)])])).toEqual([
      'P-03:a',
    ]);
  });

  it('P-04 a row without a half played', () => {
    expect(rulesOf([row('a', 'red', [null, null])])).toEqual(['P-04:a']);
  });

  it('P-05 the 1st half empty, the 2nd played: a late arrival', () => {
    expect(rulesOf([row('a', 'red', [null, half(DEF)])])).toEqual(['P-05:a']);
  });

  it('P-06 the 2nd half empty without an injury or a switch', () => {
    expect(rulesOf([row('a', 'red', [half(DEF), null])])).toEqual(['P-06:a']);
  });

  it('P-07 injured in the 1st half and played on', () => {
    expect(rulesOf([row('a', 'red', [half(DEF), half(DEF)], 1)])).toEqual([
      'P-07:a',
    ]);
    expect(
      rulesOf([
        row('a', 'red', [half(DEF), null], 1),
        row('a', 'blue', [null, half(MID)]),
      ]),
    ).toEqual(['P-07:a']);
  });

  it('P-08 two rows of one player that are not a switch at half-time', () => {
    expect(
      rulesOf([
        row('a', 'red', [half(DEF), half(DEF)]),
        row('a', 'blue', [null, half(MID)]),
      ]),
    ).toEqual(['P-08:a']);
    expect(
      rulesOf([
        row('a', 'red', [half(DEF), null]),
        row('a', 'red', [null, half(MID)]),
      ]),
    ).toEqual(['P-08:a']);
  });

  it('P-09 the order of the goals is not entered, or not all of it (S10.114)', () => {
    expect(rulesOf(fine, 1, 2, 0)).toEqual(['P-09']);
    expect(rulesOf(fine, 1, 2, 1)).toEqual(['P-09']);
    expect(rulesOf(fine, 1, 2, 3)).toEqual(['P-09']);
    // A goalless game has nothing to order: the divider is 0, the order empty
    expect(rulesOf(fine, 0, 0, 0)).toEqual([]);
    // Without the order the divider is unknown too: both are named
    expect(rulesOf(fine, null, 2, 0)).toEqual(['P-01', 'P-09']);
  });

  it('each check names the step of the wizard where it is fixed', () => {
    expect(HALVES_RULE_STEP['P-01']).toBe('order');
    expect(HALVES_RULE_STEP['P-02']).toBe('order');
    expect(HALVES_RULE_STEP['P-09']).toBe('order');
    expect(HALVES_RULE_STEP['P-05']).toBe('statistics');
  });
});

describe('Halves: in the rules of a game', () => {
  const stat = (
    playerId: string,
    teamId: string,
    halves: (HalfPosition | null)[] | undefined,
    extra: object = {},
  ) => ({
    playerId,
    teamId,
    isCaptain: playerId === 'a' || playerId === 'b',
    // From S26/27 a published game needs an MVP (S10.157)
    isMVP: playerId === 'a',
    halves,
    ...extra,
  });
  const game = (season: number, statistics: ReturnType<typeof stat>[]) => ({
    status: EnumGameStatus.Published,
    season,
    halfTimeAfter: null,
    teams: [{ id: 'red' }, { id: 'blue' }],
    statistics,
  });

  it('a game S26/27 is checked by halves', () => {
    const rules = gameRuleViolations(
      game(2027, [
        stat('a', 'red', [half(GK), half(GK)]),
        stat('b', 'blue', [half(GK), null]),
      ]),
    ).map(v => v.rule);
    expect(rules).toEqual(['P-01', 'P-06', 'P-10']);
  });

  it('a game S26/27 needs one goalkeeper in each team in each half to be published (P-10, S10.130)', () => {
    const rows = [
      stat('a', 'red', [half(DEF), half(DEF)]),
      stat('b', 'blue', [half(GK), half(GK)]),
    ];
    const of = (season: number, status = EnumGameStatus.Published) =>
      gameRuleViolations({
        ...game(season, rows),
        halfTimeAfter: 0,
        status,
      }).map(v => `${v.rule}:${v.teamId ?? ''}:${v.half ?? ''}`);
    expect(of(2027)).toEqual(['P-10:red:1', 'P-10:red:2']);
    // A draft is saved; an older season has no positions to check
    expect(of(2027, EnumGameStatus.Draft)).toEqual([]);
    expect(of(2026)).toEqual([]);
  });

  it('a game S26/27 with goals and without their order is not published (P-09)', () => {
    const goals = [
      stat('a', 'red', [half(GK), half(GK)], { goalsByFoot: 1 }),
      stat('b', 'blue', [half(GK), half(GK)], { goalsByHead: 1 }),
    ];
    const rulesOf = (events?: unknown[] | null) =>
      gameRuleViolations({
        ...game(2027, goals),
        halfTimeAfter: 1,
        events,
      }).map(v => v.rule);
    expect(rulesOf(undefined)).toEqual(['P-09']);
    expect(rulesOf(null)).toEqual(['P-09']);
    expect(rulesOf([{}])).toEqual(['P-09']);
    expect(rulesOf([{}, {}])).toEqual([]);
    // A draft is saved without the order: it is checked at the publication
    expect(
      gameRuleViolations({
        ...game(2027, goals),
        status: EnumGameStatus.Draft,
      }).map(v => v.rule),
    ).toEqual([]);
    // Before S26/27 too, the half-time with it (S10.225)
    expect(
      gameRuleViolations({ ...game(2026, goals), events: undefined }).map(
        v => v.rule,
      ),
    ).toEqual(['P-01', 'P-09']);
  });

  it('a captain is never a transfer player, in every season and status (S10.117)', () => {
    for (const season of [2025, 2027]) {
      const rules = gameRuleViolations({
        ...game(season, [
          stat('a', 'red', [half(DEF), null]),
          stat('a', 'blue', [null, half(MID)]),
          stat('b', 'blue', [half(GK), half(GK)]),
        ]),
        status: EnumGameStatus.Draft,
      }).map(v => `${v.rule}:${v.playerId ?? ''}`);
      expect(rules).toContain('captain-transfer:a');
    }
  });

  it('before S26/27 a transfer needs his halves, the divider and the order (S10.118)', () => {
    const goals = { goalsByFoot: 1 };
    const rulesOf = (rows: ReturnType<typeof stat>[], extra: object = {}) =>
      gameRuleViolations({ ...game(2026, rows), ...extra }).map(v => v.rule);
    // As the migration left an old transfer: both halves in each row, no divider, no order
    const old = [
      stat('a', 'red', [half(DEF), half(DEF)], goals),
      stat('b', 'blue', [half(GK), half(GK)]),
      stat('t', 'red', [half(MID), half(MID)]),
      stat('t', 'blue', [half(MID), half(MID)]),
    ];
    expect(rulesOf(old)).toEqual(['P-01', 'P-09', 'P-08']);
    // Completed: the 1st half for Red, the 2nd for Blue, the divider and the order
    const done = [
      old[0],
      old[1],
      stat('t', 'red', [half(MID), null]),
      stat('t', 'blue', [null, half(MID)]),
    ];
    expect(rulesOf(done, { halfTimeAfter: 1, events: [{}] })).toEqual([]);
    // Without a transfer: the divider and the order all the same (S10.225)
    expect(rulesOf(old.slice(0, 2))).toEqual(['P-01', 'P-09']);
    expect(
      rulesOf(old.slice(0, 2), { halfTimeAfter: 0, events: [{}] }),
    ).toEqual([]);
  });

  it('a game before S26/27 has no positions nor halves of ordinary players to check (S10.127)', () => {
    const rules = gameRuleViolations({
      ...game(2026, [
        stat('a', 'red', [half(DEF), null]),
        stat('b', 'blue', undefined, { position: null }),
      ]),
      halfTimeAfter: 0,
    }).map(v => v.rule);
    expect(rules).toEqual([]);
  });
});

describe('Two goalkeepers (P-10, S10.130)', () => {
  const check = (statistics: RowWithHalves[]) =>
    goalkeeperViolations(['red', 'blue'], statistics).map(
      v => `${v.teamId}:${v.half}:${v.count}`,
    );
  const keepers = [
    row('a', 'red', [half(GK), half(GK)]),
    row('b', 'blue', [half(GK), half(GK)]),
  ];

  it('one goalkeeper in each team in each half is fine', () => {
    expect(
      check([...keepers, row('c', 'red', [half(DEF), half(MID)])]),
    ).toEqual([]);
  });

  it('a team without a goalkeeper, or with two, in a half is a violation', () => {
    expect(
      check([
        row('a', 'red', [half(GK), half(DEF)]),
        row('b', 'blue', [half(GK), half(GK)]),
        row('c', 'blue', [half(GK), half(MID)]),
      ]),
    ).toEqual(['red:2:0', 'blue:1:2']);
    expect(check([])).toEqual(['red:1:0', 'red:2:0', 'blue:1:0', 'blue:2:0']);
  });

  it('counts the half: an injured goalkeeper is replaced, a transfer counts for his team of the half', () => {
    expect(
      check([
        row('a', 'red', [half(GK), null], 1),
        row('c', 'red', [half(DEF), half(GK)]),
        row('b', 'blue', [half(GK), null]),
        row('b', 'red', [null, half(DEF)]),
        row('d', 'blue', [half(MID), half(GK)]),
      ]),
    ).toEqual([]);
  });

  it('is fixed in the statistics step', () => {
    expect(HALVES_RULE_STEP['P-10']).toBe('statistics');
  });
});

describe('Positions by season (S10.127)', () => {
  it('a game has positions from S26/27 only', () => {
    expect(hasPositions(2026)).toBe(false);
    expect(hasPositions(2027)).toBe(true);
    expect(hasPositions(undefined)).toBe(false);
  });
});

describe('Halves: rows and the starting position', () => {
  it('an old row without halves played both halves in its position', () => {
    expect(halvesOf({ playerId: 'a', teamId: 'red', position: DEF })).toEqual([
      half(DEF),
      half(DEF),
    ]);
  });

  it('the starting position is the first half played', () => {
    expect(startingPosition([null, half(MID)])).toEqual(half(MID));
    expect(startingPosition([half(GK), half(MID)])).toEqual(half(GK));
    expect(startingPosition([null, null])).toEqual(half(null));
  });

  it('the schema stores both halves and derives the position from them', () => {
    const base = {
      playerId: 'p',
      teamId: 't',
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByPenalty: 0,
      assists: 0,
      isMVP: false,
      isDual: false,
      isCaptain: false,
    };
    const parsed = playerStatisticSchema.parse({
      ...base,
      position: GK,
      halves: [null, { position: MID, positionDetail: 'HOLD' }],
    });
    expect(parsed.position).toBe(MID);
    expect(parsed.positionDetail).toBe('HOLD');
    expect(parsed.injuredInHalf).toBeNull();

    const old = playerStatisticSchema.parse({ ...base, position: DEF });
    expect(old.halves).toEqual([half(DEF), half(DEF)]);
  });

  it('refuses a direction of another role in a half', () => {
    const result = playerStatisticSchema.safeParse({
      playerId: 'p',
      teamId: 't',
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByPenalty: 0,
      assists: 0,
      isMVP: false,
      isDual: false,
      isCaptain: false,
      halves: [{ position: GK, positionDetail: 'SEA' }, null],
    });
    expect(result.success).toBe(false);
  });
});
