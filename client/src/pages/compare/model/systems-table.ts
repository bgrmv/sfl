import {
  EnumPlayerPosition,
  HALVES_SINCE_SEASON,
  ancientGamePoints,
  playerGamePoints,
  playerPointsBreakdown,
  type TeamResult,
} from '@sfl/domain';

type PointsStatistic = Parameters<typeof playerGamePoints>[0];

export interface SystemsRow {
  id: string;
  metric: string;
  ancient: string;
  positional: string;
  same: boolean;
}

export interface SystemsPoints {
  ancient: number;
  positional: number;
}

/** `+0.5`, `−2`, `0`: points with a sign, a real minus. */
export function formatPoints(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return sign + Math.abs(value);
}

/**
 * The points of a player who played one whole game S26/27 in one role, counted in both
 * systems by the same function as the ratings. `stat` must not change the result.
 */
export function pointsInGame(
  role: EnumPlayerPosition,
  result: TeamResult,
  stat: { assists?: number } = {},
): SystemsPoints {
  const half = { position: role, positionDetail: null };
  const { ancient, positional } = playerPointsBreakdown(
    {
      season: HALVES_SINCE_SEASON,
      teams: [{ id: 'own' }, { id: 'rival' }],
      statistics: [
        { ...stat, playerId: 'player', teamId: 'own', halves: [half, half] },
        {
          playerId: 'mate',
          teamId: 'own',
          goalsByFoot: result === 'won' ? 1 : 0,
        },
        {
          playerId: 'opponent',
          teamId: 'rival',
          goalsByFoot: result === 'lost' ? 1 : 0,
        },
      ],
    },
    'player',
  );
  return { ancient: ancient.totalPoints, positional: positional.totalPoints };
}

const ROLES: [EnumPlayerPosition, string][] = [
  [EnumPlayerPosition.Goalkeeper, 'goalkeeper'],
  [EnumPlayerPosition.Defender, 'defender'],
  [EnumPlayerPosition.Midfielder, 'midfielder'],
  [EnumPlayerPosition.Forward, 'forward'],
];

function row(id: string, metric: string, points: SystemsPoints[]): SystemsRow {
  const text = (system: keyof SystemsPoints) =>
    points.map(p => formatPoints(p[system])).join(' / ');
  const ancient = text('ancient');
  const positional = text('positional');
  return { id, metric, ancient, positional, same: ancient === positional };
}

const action = (
  id: string,
  metric: string,
  stat: PointsStatistic,
  headAssists = 0,
) =>
  row(id, metric, [
    {
      ancient: ancientGamePoints(stat, headAssists),
      positional: playerGamePoints(stat, headAssists),
    },
  ]);

/** What gives how much in each system: every number comes from `@sfl/domain`. */
export function systemsTable(): SystemsRow[] {
  return [
    action('goal-foot', 'Goal by foot', { goalsByFoot: 1 }),
    action('goal-head', 'Goal by head', { goalsByHead: 1 }),
    action('goal-penalty', 'Penalty', { goalsByPenalty: 1 }),
    action('assist', 'Assist', { assists: 1 }),
    action('assist-head', 'Assist before a goal by head', { assists: 1 }, 1),
    action('own-goal', 'Own goal', { goalsByOwn: 1 }),
    ...ROLES.map(([role, name]) =>
      row(`result-${role}`, `Win / loss, ${name}`, [
        pointsInGame(role, 'won'),
        pointsInGame(role, 'lost'),
      ]),
    ),
    // The same for every role: checked by the test
    row('draw', 'Draw, any position', [
      pointsInGame(EnumPlayerPosition.Defender, 'draw'),
    ]),
  ];
}
