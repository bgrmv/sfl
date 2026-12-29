import {
  EnumPlayerPosition,
  HALVES_SINCE_SEASON,
  ancientGamePoints,
  playerGamePoints,
  playerPointsBreakdown,
  type TeamResult,
} from '@sfl/domain';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { COMPARE_TEXTS } from '../i18n';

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
  return sign + numberText(Math.abs(value));
}

/**
 * The points of a player who played one whole game S26/27 in one role, counted in both
 * systems by the same function as the ratings. `stat` must not change the result.
 */
export function pointsInGame(
  role: EnumPlayerPosition,
  result: TeamResult,
  stat: { assists?: number } = {},
): SystemsPoints & { own: SystemsPoints; bonus: SystemsPoints } {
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
  const own = ({ lines }: typeof ancient) =>
    lines.reduce((sum, l) => sum + (l.kind === 'goals' ? l.points : 0), 0);
  const total = {
    ancient: ancient.totalPoints,
    positional: positional.totalPoints,
  };
  const actions = { ancient: own(ancient), positional: own(positional) };
  return {
    ...total,
    own: actions,
    bonus: {
      ancient: total.ancient - actions.ancient,
      positional: total.positional - actions.positional,
    },
  };
}

/** The four roles and the names of their words. */
export const ROLES = [
  [EnumPlayerPosition.Goalkeeper, 'GK'],
  [EnumPlayerPosition.Defender, 'DEF'],
  [EnumPlayerPosition.Midfielder, 'MID'],
  [EnumPlayerPosition.Forward, 'FWD'],
] as const;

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
  extras: Parameters<typeof playerGamePoints>[2] = {},
) =>
  row(id, metric, [
    {
      ancient: ancientGamePoints(stat, headAssists, extras),
      positional: playerGamePoints(stat, headAssists, extras),
    },
  ]);

/** What gives how much in each system: every number comes from `@sfl/domain`. */
export function systemsTable(): SystemsRow[] {
  const t = COMPARE_TEXTS().systems.rows;
  const positions = LEAGUE_TEXTS().positions;
  return [
    action('goal-foot', t.foot, { goalsByFoot: 1 }),
    action('goal-head', t.head, { goalsByHead: 1 }),
    action('goal-penalty', t.penalty, { goalsByPenalty: 1 }),
    action('goal-penalty-head', t.penaltyHead, { goalsByPenalty: 1 }, 0, {
      penalties: 1,
    }),
    action('assist', t.assist, { assists: 1 }),
    action('assist-head', t.assistHead, { assists: 1 }, 1),
    action('own-goal', t.own, { goalsByOwn: 1 }),
    action('own-goal-head', t.ownHead, { goalsByOwn: 1 }, 0, { own: 1 }),
    ...ROLES.map(([role, name]) =>
      row(`result-${role}`, t.result(positions[name].toLowerCase()), [
        pointsInGame(role, 'won'),
        pointsInGame(role, 'lost'),
      ]),
    ),
    // The same for every role: checked by the test
    row('draw', t.draw, [pointsInGame(EnumPlayerPosition.Defender, 'draw')]),
  ];
}
