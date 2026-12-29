import { teamColorVar } from '@entities/team';
import { goalWeight } from '@sfl/domain';
import { goalHelpers, type GameEvent, type GameEventKind } from '@sfl/schemas';

interface TeamLike {
  id: string;
  name: string;
  /** The player id of the captain. */
  captainId?: string;
  color?: string | null;
}
interface RowLike {
  playerId: string;
  teamId: string;
  goalsByFoot?: number | null;
  goalsByHead?: number | null;
  goalsByPenalty?: number | null;
  goalsByOwn?: number | null;
  assists?: number | null;
}

export interface SummarySide {
  id: string;
  name: string;
  captainId?: string;
  /** The CSS colour of the team itself (`teamColorVar`), not of its place. */
  color: string;
  players: number;
  goals: number;
  heads: number;
  assists: number;
}

const n = (x: number | null | undefined) => x ?? 0;

/**
 * The numbers of the bar on top of the wizard (board SummaryBar): per team the players, the goals,
 * the headers and the assists, and the score. An own goal counts for the rivals of its author; the
 * order says which penalties and own goals came after a header and weigh 2 (S10.222).
 */
export function summarySides(
  teams: readonly TeamLike[],
  rows: readonly RowLike[],
  events: readonly GameEvent[] = [],
): { sides: SummarySide[]; score: [number, number] } {
  const own = (teamId: string) =>
    rows
      .filter(r => r.teamId !== teamId)
      .reduce((s, r) => s + n(r.goalsByOwn), 0);
  const afterHeader = (teamId: string) =>
    events.filter(
      e => e.teamId === teamId && e.kind !== 'head' && goalWeight(e) === 2,
    ).length;
  const sides = teams.slice(0, 2).map((t, place) => {
    const mine = rows.filter(r => r.teamId === t.id);
    const sum = (k: keyof RowLike) =>
      mine.reduce((s, r) => s + n(r[k] as number | undefined), 0);
    return {
      id: t.id,
      name: t.name,
      ...(t.captainId ? { captainId: t.captainId } : null),
      color: teamColorVar(t.color, place),
      players: mine.length,
      // GLOSSARY: score — a header weighs 2
      goals:
        sum('goalsByFoot') +
        sum('goalsByHead') * 2 +
        sum('goalsByPenalty') +
        own(t.id) +
        afterHeader(t.id),
      heads: sum('goalsByHead'),
      assists: sum('assists'),
    };
  });
  return { sides, score: [sides[0]?.goals ?? 0, sides[1]?.goals ?? 0] };
}

/** Goals of each kind and assists: of the totals of the players or of the goal order. */
export type KindTotals = Record<GameEventKind | 'assist', number>;

export function totalsOfRows(rows: readonly RowLike[]): KindTotals {
  const sum = (k: keyof RowLike) =>
    rows.reduce((s, r) => s + n(r[k] as number | undefined), 0);
  return {
    goal: sum('goalsByFoot'),
    head: sum('goalsByHead'),
    penalty: sum('goalsByPenalty'),
    own: sum('goalsByOwn'),
    assist: sum('assists'),
  };
}

export function totalsOfOrder(events: readonly GameEvent[]): KindTotals {
  const count = (k: GameEventKind) => events.filter(e => e.kind === k).length;
  return {
    goal: count('goal'),
    head: count('head'),
    penalty: count('penalty'),
    own: count('own'),
    assist: events.reduce((s, e) => s + goalHelpers(e).length, 0),
  };
}

export type OrderCheckKey = GameEventKind | 'assist' | 'people';

export interface OrderCheck {
  key: OrderCheckKey;
  ok: boolean;
  text: string;
}

const WORD: Record<GameEventKind | 'assist', [string, string]> = {
  goal: ['goal', 'goals'],
  head: ['header', 'headers'],
  penalty: ['penalty', 'penalties'],
  own: ['own goal', 'own goals'],
  assist: ['assist', 'assists'],
};

/**
 * What the goal order proves, check by check: every goal of each kind and every assist of the totals
 * is in the order, and every scorer and assister plays for the right team.
 */
export function orderChecks(input: {
  totals: KindTotals;
  order: KindTotals;
  violations: readonly { path: string; message: string }[];
}): OrderCheck[] {
  const kinds = (['goal', 'head', 'penalty', 'own', 'assist'] as const).map(
    key => {
      const want = input.totals[key];
      const have = input.order[key];
      const word = WORD[key][want === 1 ? 0 : 1];
      return {
        key,
        ok: want === have,
        text:
          want === have
            ? want === 0
              ? `No ${WORD[key][1]}`
              : want === 1
                ? `The only ${word} is in the order`
                : `All ${want} ${word} are in the order`
            : `${have} of ${want} ${word} are in the order`,
      };
    },
  );
  const people = input.violations.find(v =>
    /^events\.\d+\.(authorId|assistIds|attackerId|teamId)/.test(v.path),
  );
  return [
    ...kinds,
    {
      key: 'people',
      ok: !people,
      text:
        people?.message ?? 'Every scorer and assister plays for the right team',
    },
  ];
}
