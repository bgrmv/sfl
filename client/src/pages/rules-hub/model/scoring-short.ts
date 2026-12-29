import type { IGameDTO } from '@entities/game';
import { teamColorVar } from '@entities/team';
import {
  EnumPlayerPosition,
  POSITIONAL_DRAW_POINTS,
  ROLE_BONUS,
  ancientGamePoints,
  playerGamePoints,
  playerPointsBreakdown,
  type GameInput,
  type PointsLine,
} from '@sfl/domain';
import { EXAMPLES, gameOf } from '@sfl/domain/halves-examples';
import { hasPositionalSystem } from '@sfl/schemas';
import type { RatingSystemName } from '@shared/store/rating-system.store';

const {
  Goalkeeper: GK,
  Defender: DEF,
  Midfielder: MID,
  Forward: FWD,
} = EnumPlayerPosition;

export const ROLE_TITLE: Record<EnumPlayerPosition, string> = {
  [GK]: 'goalkeeper',
  [DEF]: 'defender',
  [MID]: 'midfielder',
  [FWD]: 'forward',
};
export const ROLES = [GK, DEF, MID, FWD] as const;

/** `+0.5`, `−2`, `0`: points with a real minus sign. */
export function points(value: number) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return sign + Math.abs(value);
}

export interface PointsNumber {
  id: string;
  value: number;
  title: string;
  note: string;
}

/** What each action gives, counted by the domain in the chosen system. */
export function fiveNumbers(system: RatingSystemName): PointsNumber[] {
  const count = system === 'Positional' ? playerGamePoints : ancientGamePoints;
  return [
    {
      id: 'foot',
      value: count({ goalsByFoot: 1 }, 0),
      title: 'Goal by foot',
      note: `So does a penalty; after a header it is ${points(count({ goalsByPenalty: 1 }, 0, { penalties: 1 }))}`,
    },
    {
      id: 'head',
      value: count({ goalsByHead: 1 }, 0),
      title: 'Goal by head',
      note: 'Two in the score as well',
    },
    {
      id: 'assist',
      value: count({ assists: 1 }, 0),
      title: 'Assist',
      note: 'Also the last touch before an own goal, and the fouled player before a penalty',
    },
    {
      id: 'assist-head',
      value: count({ assists: 1 }, 1),
      title: 'Assist to a header',
      note: 'Twice, like the goal; also when a penalty or an own goal follows the header',
    },
    {
      id: 'own',
      value: count({ goalsByOwn: 1 }, 0),
      title: 'Own goal',
      note:
        system === 'Positional'
          ? `After a header ${points(count({ goalsByOwn: 1 }, 0, { own: 1 }))}, and 2 in the score; ${points(ancientGamePoints({ goalsByOwn: 1 }, 0))} in Ancient`
          : `${points(playerGamePoints({ goalsByOwn: 1 }, 0))} in Positional`,
    },
  ];
}

/** The part of the details that says more. */
export type DetailId = 'outcomes' | 'halves' | 'mvp';

export interface ShortAnswer {
  id: DetailId;
  title: string;
  text: string;
  more: string;
}

export function shortAnswers(system: RatingSystemName): ShortAnswer[] {
  const positional = system === 'Positional';
  const bonuses = ROLES.map(
    role => `${ROLE_TITLE[role]} ±${ROLE_BONUS[role]}`,
  ).join(', ');
  return [
    {
      id: 'outcomes',
      title: 'A win or a loss',
      text: positional
        ? `Plus for a win, minus for a loss, by your position: ${bonuses}. A draw gives ${points(POSITIONAL_DRAW_POINTS)} to everyone who played.`
        : 'Gives no points. It makes the form, the balance and the win rate.',
      more: 'More about outcomes',
    },
    {
      id: 'halves',
      title: 'Changed the team at half-time',
      text: positional
        ? 'The goals and assists stay yours. Each half counts by its own score, for the team you played it for.'
        : 'The goals and assists stay yours, whichever team you scored for.',
      more: 'More about transfers',
    },
    {
      id: 'mvp',
      title: 'MVP',
      text: 'A medal, not points. The organiser names it after the game.',
      more: 'More about MVP',
    },
  ];
}

export interface ExamplePerson {
  name: string;
  number?: number | null;
}

export interface PointsExample {
  name: string;
  /** Only for a real player: the colour of the team and the number. */
  shirt: { color: string; number: number | null } | null;
  /** The game to open; null for the made-up example. */
  game: { season: number; number: number } | null;
  terms: { label: string; value: number }[];
  total: number;
}

type GoalsLine = Extract<PointsLine, { kind: 'goals' }>;
type HalfLine = Extract<PointsLine, { kind: 'half' }>;

const times = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** Goals and assists by kind; own goals are not here, the example has none. */
function actionTerms(line: GoalsLine) {
  const plain = line.assists - line.assistsForHead;
  const headed = line.penaltiesAfterHeader ?? 0;
  const penalties = line.goalsByPenalty - headed;
  return [
    {
      count: line.goalsByFoot,
      label: times(line.goalsByFoot, 'goal by foot', 'goals by foot'),
      value: playerGamePoints({ goalsByFoot: line.goalsByFoot }, 0),
    },
    {
      count: line.goalsByHead,
      label: times(line.goalsByHead, 'goal by head', 'goals by head'),
      value: playerGamePoints({ goalsByHead: line.goalsByHead }, 0),
    },
    {
      count: penalties,
      label: times(penalties, 'penalty', 'penalties'),
      value: playerGamePoints({ goalsByPenalty: penalties }, 0),
    },
    {
      count: headed,
      label: times(
        headed,
        'penalty after a header',
        'penalties after a header',
      ),
      value: playerGamePoints({ goalsByPenalty: headed }, 0, {
        penalties: headed,
      }),
    },
    {
      count: plain,
      label: times(plain, 'assist'),
      value: playerGamePoints({ assists: plain }, 0),
    },
    {
      count: line.assistsForHead,
      label: times(
        line.assistsForHead,
        'assist to a header',
        'assists to a header',
      ),
      value: playerGamePoints(
        { assists: line.assistsForHead },
        line.assistsForHead,
      ),
    },
  ]
    .filter(t => t.count > 0)
    .map(({ label, value }) => ({ label, value }));
}

const RESULT: Record<HalfLine['outcome'], string> = {
  won: 'a win',
  draw: 'a draw',
  lost: 'a loss',
  injured: 'an injury',
};

/** The bonus of a whole game: both halves have the same result, the roles may differ. */
function bonusTerm(halves: HalfLine[]) {
  const roles = [...new Set(halves.map(h => h.role!))].map(r => ROLE_TITLE[r]);
  return {
    label: `${RESULT[halves[0].outcome]} as a ${roles.join(', then a ')}`,
    value: halves.reduce((sum, h) => sum + h.points, 0),
  };
}

/** The points of an ordinary player, term by term; null when some of it is not known. */
function countedFor(
  game: GameInput,
  playerId: string,
  system: RatingSystemName,
): Pick<PointsExample, 'terms' | 'total'> | null {
  const positional = system === 'Positional';
  if (positional && !hasPositionalSystem(game.season ?? 0)) return null;
  const breakdown = playerPointsBreakdown(game, playerId);
  const { lines, totalPoints } = positional
    ? breakdown.positional
    : breakdown.ancient;
  const goals = lines.find(l => l.kind === 'goals');
  if (!goals) return null;
  const terms = actionTerms(goals);
  if (positional) {
    const halves = lines.filter(l => l.kind === 'half');
    if (breakdown.unknownHalves || !halves.length || halves.some(h => !h.role))
      return null;
    terms.push(bonusTerm(halves));
  }
  return { terms, total: totalPoints };
}

/**
 * An example out of the published games, newest first: the best scorer of the newest game who
 * has both goals and assists. Not a transfer, an injury or an own goal: those need more words.
 */
export function pickExample(
  games: readonly IGameDTO[],
  people: ReadonlyMap<string, ExamplePerson>,
  system: RatingSystemName,
): PointsExample | null {
  for (const game of games) {
    if (game.status !== 'published') continue;
    const best = game.statistics
      .filter(
        s =>
          people.has(s.playerId) &&
          s.assists > 0 &&
          s.goalsByFoot + s.goalsByHead + s.goalsByPenalty > 0 &&
          !s.goalsByOwn &&
          !s.injuredInHalf &&
          game.statistics.filter(o => o.playerId === s.playerId).length === 1,
      )
      .map(s => ({
        ...countedFor(game as GameInput, s.playerId, system)!,
        row: s,
      }))
      .filter(c => c.terms)
      .sort((a, b) => b.total - a.total)[0];
    if (!best) continue;
    const { name, number } = people.get(best.row.playerId)!;
    const place = game.teams.findIndex(t => t.id === best.row.teamId);
    return {
      name,
      shirt: {
        color: teamColorVar(game.teams[place]?.color, place),
        number: number ?? null,
      },
      game: { season: game.season, number: game.number },
      terms: best.terms,
      total: best.total,
    };
  }
  return null;
}

/** No game to show: H-04 of docs/specs/halves.md, counted like any other. */
export function workedExample(system: RatingSystemName): PointsExample {
  return {
    name: 'A player',
    shirt: null,
    game: null,
    ...countedFor(gameOf(EXAMPLES['H-04']), 'p', system)!,
  };
}
