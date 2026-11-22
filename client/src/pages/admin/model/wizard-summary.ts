import type { GameEvent, GameEventKind } from '@sfl/schemas';

interface TeamLike {
  id: string;
  name: string;
}
interface RowLike {
  playerId: string;
  teamId: string;
  goalsByLeg?: number | null;
  goalsByHead?: number | null;
  goalsByPenalty?: number | null;
  goalsByAuto?: number | null;
  passes?: number | null;
}

export interface SummarySide {
  id: string;
  name: string;
  players: number;
  goals: number;
  heads: number;
  passes: number;
}

const n = (x: number | null | undefined) => x ?? 0;

/**
 * The numbers of the bar on top of the wizard (board SummaryBar): per team the players, the goals,
 * the headers and the passes, and the score. An own goal counts for the rivals of its author.
 */
export function summarySides(
  teams: readonly TeamLike[],
  rows: readonly RowLike[],
): { sides: SummarySide[]; score: [number, number] } {
  const own = (teamId: string) =>
    rows
      .filter(r => r.teamId !== teamId)
      .reduce((s, r) => s + n(r.goalsByAuto), 0);
  const sides = teams.slice(0, 2).map(t => {
    const mine = rows.filter(r => r.teamId === t.id);
    const sum = (k: keyof RowLike) =>
      mine.reduce((s, r) => s + n(r[k] as number | undefined), 0);
    return {
      id: t.id,
      name: t.name,
      players: mine.length,
      // GLOSSARY: score — a header weighs 2
      goals:
        sum('goalsByLeg') +
        sum('goalsByHead') * 2 +
        sum('goalsByPenalty') +
        own(t.id),
      heads: sum('goalsByHead'),
      passes: sum('passes'),
    };
  });
  return { sides, score: [sides[0]?.goals ?? 0, sides[1]?.goals ?? 0] };
}

/** Goals of each kind and passes: of the totals of the players or of the goal order. */
export type KindTotals = Record<GameEventKind | 'pass', number>;

export function totalsOfRows(rows: readonly RowLike[]): KindTotals {
  const sum = (k: keyof RowLike) =>
    rows.reduce((s, r) => s + n(r[k] as number | undefined), 0);
  return {
    goal: sum('goalsByLeg'),
    head: sum('goalsByHead'),
    penalty: sum('goalsByPenalty'),
    own: sum('goalsByAuto'),
    pass: sum('passes'),
  };
}

export function totalsOfOrder(events: readonly GameEvent[]): KindTotals {
  const count = (k: GameEventKind) => events.filter(e => e.kind === k).length;
  return {
    goal: count('goal'),
    head: count('head'),
    penalty: count('penalty'),
    own: count('own'),
    pass: events
      .filter(e => e.kind !== 'own')
      .reduce((s, e) => s + e.assistIds.length, 0),
  };
}

export type OrderCheckKey = GameEventKind | 'pass' | 'people';

export interface OrderCheck {
  key: OrderCheckKey;
  ok: boolean;
  text: string;
}

const WORD: Record<GameEventKind | 'pass', [string, string]> = {
  goal: ['goal', 'goals'],
  head: ['header', 'headers'],
  penalty: ['penalty', 'penalties'],
  own: ['own goal', 'own goals'],
  pass: ['pass', 'passes'],
};

/**
 * What the goal order proves, check by check: every goal of each kind and every pass of the totals
 * is in the order, and every scorer and passer plays for the right team.
 */
export function orderChecks(input: {
  totals: KindTotals;
  order: KindTotals;
  violations: readonly { path: string; message: string }[];
}): OrderCheck[] {
  const kinds = (['goal', 'head', 'penalty', 'own', 'pass'] as const).map(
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
              : `All ${want} ${word} are in the order`
            : `${have} of ${want} ${word} are in the order`,
      };
    },
  );
  const people = input.violations.find(v =>
    /^events\.\d+\.(authorId|assistIds|teamId)/.test(v.path),
  );
  return [
    ...kinds,
    {
      key: 'people',
      ok: !people,
      text:
        people?.message ?? 'Every scorer and passer plays for the right team',
    },
  ];
}
