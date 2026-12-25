// The examples H-01…H-18 of docs/specs/halves.md as whole games (S10.111): one fixture for
// the tests of the domain, the API tests of the server (S10.112) and the page of the points,
// which counts its examples from them (S10.70): `@sfl/domain/halves-examples`.
import type {
  GameEvent,
  GameInput,
  GamePlayerStatistic,
} from './game-metadata.js';
import { EnumPlayerPosition } from './metadata.js';

export type Role = 'GK' | 'DEF' | 'MID' | 'FWD';
export type Team = 'red' | 'blue';
/** A goal: the half, the team it counts for, the author, the kind, the assisters. */
export type Goal = [1 | 2, Team, string, GameEvent['kind'], string[]?];
/** [points, plus-minus, LR] */
export type Numbers = [number, number, number];

export interface Example {
  what: string;
  season?: number;
  /** The half-time divider is known; by default only from S26/27, where it is required. */
  halfTimeKnown?: boolean;
  /** The rows of the player `p`: the team, the role of each half (null: not played), the injury. */
  rows: { team: Team; halves: [Role | null, Role | null]; injured?: 1 | 2 }[];
  goals: Goal[];
  ancient: Numbers;
  positional: Numbers;
}

const ROLE: Record<Role, EnumPlayerPosition> = {
  GK: EnumPlayerPosition.Goalkeeper,
  DEF: EnumPlayerPosition.Defender,
  MID: EnumPlayerPosition.Midfielder,
  FWD: EnumPlayerPosition.Forward,
};

export const red = (halves: [Role | null, Role | null], injured?: 1 | 2) => [
  { team: 'red' as const, halves, injured },
];

// Red (the first draft) and Blue; `r` and `b` score for their teams, `p` is the player
export const EXAMPLES: Record<string, Example> = {
  'H-01': {
    what: 'DEF the whole game, 1 assist',
    rows: red(['DEF', 'DEF']),
    goals: [
      [1, 'red', 'r', 'goal', ['p']],
      [1, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [1, 2, 1],
    positional: [4, 2, 1],
  },
  'H-02': {
    what: 'DEF the whole game, nothing',
    rows: red(['DEF', 'DEF']),
    goals: [
      [1, 'blue', 'b', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, -1, -1],
    positional: [-3, -1, -1],
  },
  'H-03': {
    what: 'MID the whole game, a goal by foot',
    rows: red(['MID', 'MID']),
    goals: [
      [1, 'red', 'p', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [2, 'red', 'r', 'goal'],
    ],
    ancient: [1, 0, 0],
    positional: [1.5, 0, 0],
  },
  'H-04': {
    what: 'DEF → FWD, a goal by foot and an assist',
    rows: red(['DEF', 'FWD']),
    goals: [
      [1, 'red', 'p', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [2, 'red', 'r', 'goal', ['p']],
    ],
    ancient: [2, 1, 1],
    positional: [4, 1, 1],
  },
  'H-05': {
    what: 'GK → MID, nothing',
    rows: red(['GK', 'MID']),
    goals: [
      [1, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, -2, -1],
    positional: [-3, -2, -1],
  },
  'H-06': {
    what: 'GK, injured in the 2nd half',
    rows: red(['GK', 'GK'], 2),
    goals: [
      [1, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, 2, 1],
    positional: [2, 1, 0.5],
  },
  'H-07': {
    what: 'FWD, a goal by foot, then injured in the 1st half',
    rows: red(['FWD', null], 1),
    goals: [
      [1, 'red', 'p', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [1, -1, -1],
    positional: [1, 0, 0],
  },
  'H-08': {
    what: 'DEF played the 1st half, injured at half-time',
    rows: red(['DEF', null], 2),
    goals: [
      [1, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, 0, 0],
    positional: [1.5, 1, 0.5],
  },
  'H-09': {
    what: 'DEF → MID, injured in the 2nd half',
    rows: red(['DEF', 'MID'], 2),
    goals: [
      [1, 'red', 'r', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, -2, -1],
    positional: [0.25, 0, 0],
  },
  'H-10': {
    what: 'transfer: 1st half Red DEF, 2nd Blue MID, 1 assist for Blue',
    rows: [
      { team: 'red', halves: ['DEF', null] },
      { team: 'blue', halves: [null, 'MID'] },
    ],
    goals: [
      [1, 'red', 'r', 'goal'],
      [1, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal', ['p']],
    ],
    ancient: [1, 3, 1],
    positional: [3.5, 3, 1],
  },
  'H-11': {
    what: 'transfer: 1st half Red MID, 2nd Blue FWD, nothing',
    rows: [
      { team: 'red', halves: ['MID', null] },
      { team: 'blue', halves: [null, 'FWD'] },
    ],
    goals: [
      [1, 'blue', 'b', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, -1, -0.5],
    positional: [-0.75, -1, -0.5],
  },
  'H-12': {
    what: 'FWD the whole game: an assist before a goal by head, a penalty, an own goal',
    rows: red(['FWD', 'FWD']),
    goals: [
      [1, 'red', 'r', 'head', ['p']],
      [1, 'blue', 'b', 'goal'],
      [1, 'blue', 'p', 'own'],
      [2, 'red', 'p', 'penalty'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    // ANCIENT knows no own goals (owner 2026-12-22): 2 + 1, the −1 only in POSITIONAL
    ancient: [3, 1, 1],
    positional: [3, 1, 1],
  },
  'H-13': {
    what: 'before S26/27 (S25/26): DEF, 1 assist',
    season: 2026,
    rows: red(['DEF', 'DEF']),
    goals: [
      [1, 'red', 'r', 'goal', ['p']],
      [1, 'red', 'r', 'goal'],
    ],
    ancient: [1, 2, 1],
    positional: [4, 2, 1],
  },
  'H-14': {
    what: 'before S26/27: GK, nothing',
    season: 2026,
    rows: red(['GK', 'GK']),
    goals: [
      [1, 'red', 'r', 'goal'],
      [1, 'blue', 'b', 'goal'],
    ],
    ancient: [0, 0, 0],
    positional: [0.5, 0, 0],
  },
  'H-15': {
    what: 'before S26/27: a transfer, halves not entered, a goal by foot',
    season: 2026,
    rows: [
      { team: 'red', halves: ['MID', 'MID'] },
      { team: 'blue', halves: ['MID', 'MID'] },
    ],
    goals: [
      [1, 'red', 'p', 'goal'],
      [1, 'red', 'r', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [1, 'blue', 'b', 'goal'],
    ],
    ancient: [1, 0, 0],
    positional: [1, 0, 0],
  },
  // The example of the owner (2026-12-21): Red loses the 1st half 2:3, the player moves to Blue,
  // Blue loses the 2nd half 3:4; −1 and −1 make −2
  'H-16': {
    what: 'transfer: 1st half Red DEF, 2nd Blue MID, both halves lost',
    rows: [
      { team: 'red', halves: ['DEF', null] },
      { team: 'blue', halves: [null, 'MID'] },
    ],
    goals: [
      [1, 'red', 'r', 'goal'],
      [1, 'red', 'r', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [1, 'blue', 'b', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, -2, -1],
    positional: [-2.5, -2, -1],
  },
  'H-17': {
    what: 'before S26/27: a transfer, halves not entered, Red won',
    season: 2026,
    rows: [
      { team: 'red', halves: ['DEF', 'DEF'] },
      { team: 'blue', halves: ['DEF', 'DEF'] },
    ],
    goals: [
      [1, 'red', 'r', 'goal'],
      [1, 'red', 'r', 'goal'],
      [2, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, 0, 0],
    positional: [0, 0, 0],
  },
  'H-18': {
    what: 'before S26/27: a transfer with the halves entered, 1st half Red DEF, 2nd Blue MID',
    season: 2026,
    halfTimeKnown: true,
    rows: [
      { team: 'red', halves: ['DEF', null] },
      { team: 'blue', halves: [null, 'MID'] },
    ],
    goals: [
      [1, 'red', 'r', 'goal'],
      [2, 'blue', 'b', 'goal'],
      [2, 'blue', 'b', 'goal'],
    ],
    ancient: [0, 3, 1],
    positional: [2.5, 3, 1],
  },
};

/** The game of an example: the order of the goals, the divider and the rows of the statistics. */
export function gameOf(example: Example): GameInput {
  const season = example.season ?? 2027;
  const goals = [...example.goals].sort((a, b) => a[0] - b[0]);
  const rows = new Map<string, GamePlayerStatistic>();
  const rowOf = (playerId: string, teamId: Team) => {
    const key = `${playerId}:${teamId}`;
    if (!rows.has(key)) {
      rows.set(key, {
        playerId,
        teamId,
        goalsByFoot: 0,
        goalsByHead: 0,
        goalsByPenalty: 0,
        goalsByOwn: 0,
        assists: 0,
        isCaptain: playerId !== 'p',
        halves: [
          { position: ROLE.MID, positionDetail: null },
          { position: ROLE.MID, positionDetail: null },
        ],
      });
    }
    return rows.get(key)!;
  };
  for (const row of example.rows) {
    Object.assign(rowOf('p', row.team), {
      isDual: example.rows.length > 1,
      injuredInHalf: row.injured ?? null,
      halves: row.halves.map(role =>
        role ? { position: ROLE[role], positionDetail: null } : null,
      ),
    });
  }
  rowOf('r', 'red');
  rowOf('b', 'blue');
  // From S26/27 each team has one goalkeeper in each half (P-10, S10.130): the captain keeps
  // the goal in the halves where `p` does not; the numbers of `p` do not depend on it
  if (season >= 2027) {
    for (const [captain, team] of [
      ['r', 'red'],
      ['b', 'blue'],
    ] as const) {
      const row = rowOf(captain, team);
      row.halves = [0, 1].map(h => {
        const pKeeps = example.rows.some(
          r => r.team === team && r.halves[h] === 'GK',
        );
        return { position: pKeeps ? ROLE.MID : ROLE.GK, positionDetail: null };
      });
    }
  }
  const rival = (team: Team): Team => (team === 'red' ? 'blue' : 'red');
  // The row of `p` for a goal: the one of the team he played for in that half
  const teamOfP = (half: 1 | 2, fallback: Team) =>
    example.rows.find(r => r.halves[half - 1])?.team ?? fallback;
  const events: GameEvent[] = goals.map(
    ([half, teamId, author, kind, assists = []]) => {
      const authorTeam =
        kind === 'own'
          ? rival(teamId)
          : author === 'p'
            ? teamOfP(half, teamId)
            : teamId;
      const field = {
        goal: 'goalsByFoot',
        head: 'goalsByHead',
        penalty: 'goalsByPenalty',
        own: 'goalsByOwn',
      }[kind] as 'goalsByFoot';
      const row = rowOf(author, authorTeam);
      row[field] = (row[field] ?? 0) + 1;
      for (const id of assists) {
        const r = rowOf(id, id === 'p' ? teamOfP(half, teamId) : teamId);
        r.assists = (r.assists ?? 0) + 1;
      }
      return { kind, teamId, authorId: author, assistIds: assists };
    },
  );
  return {
    season,
    teams: [{ id: 'red' }, { id: 'blue' }],
    statistics: [...rows.values()],
    events,
    halfTimeAfter:
      (example.halfTimeKnown ?? season >= 2027)
        ? goals.filter(g => g[0] === 1).length
        : null,
  };
}
