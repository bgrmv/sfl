// Two players side by side: their games in one team and against each other, and as captains
// (GLOSSARY «Вместе и друг против друга», «Личные встречи», S10.59). Pure: published games come in.
import type {
  CaptainResults,
  MeetingGame,
  PlayerRecord,
  SystemComparison,
} from '@sfl/schemas';
import { outcomeOf, type RatingSystemKey } from './outcomes.js';
import { addOutcome, isTransfer, newRecord } from './player-profile.js';
import { compareRounds, type RangeGameInput } from './player-range-metadata.js';

export interface CompareGameInput extends RangeGameInput {
  playedAt: string;
}

/** How many of their last games are listed. */
const LAST_SHOWN = 5;

/** The goals of a team and of its rival. */
function scoreOf({ metadata }: RangeGameInput, first: boolean) {
  const { scoreFirstDraft: f, scoreSecondDraft: s } = metadata;
  return first ? { own: f, other: s } : { own: s, other: f };
}

/** By the score, so it is the same from both sides, whatever the system says of an injured one. */
const recordOf = (games: readonly MeetingGame[]): PlayerRecord =>
  games.reduce((record, { scoreA, scoreB }) => {
    addOutcome(record, scoreA > scoreB ? 'W' : scoreA < scoreB ? 'L' : 'D');
    return record;
  }, newRecord());

/** What his teams did in the games he captained, by the draft (GLOSSARY «Счёт капитана»). */
function captainResults(
  games: readonly RangeGameInput[],
  playerId: string,
  system: RatingSystemKey,
): CaptainResults {
  const results: CaptainResults = {
    first: newRecord(),
    second: newRecord(),
    goalsFor: 0,
    goalsAgainst: 0,
  };
  for (const game of games) {
    const row = game.metadata.players?.[playerId];
    const first = game.metadata.captainFirstDraft === playerId;
    if (!row || (!first && game.metadata.captainSecondDraft !== playerId))
      continue;
    addOutcome(first ? results.first : results.second, outcomeOf(row, system));
    const { own, other } = scoreOf(game, first);
    results.goalsFor += own;
    results.goalsAgainst += other;
  }
  return results;
}

/** Players `a` and `b` in the games the system counts; the records are from the side of `a`. */
export function comparePlayers(
  games: readonly CompareGameInput[],
  [a, b]: readonly [string, string],
  system: RatingSystemKey,
): Omit<SystemComparison, 'style'> {
  const counted = games.filter(g =>
    [a, b].some(id => (g.metadata.players?.[id]?.[system] ?? null) !== null),
  );
  const met: (MeetingGame & { captains: boolean })[] = [...counted]
    .sort((x, y) => compareRounds(y, x))
    .flatMap(game => {
      const { players, captainFirstDraft, captainSecondDraft } = game.metadata;
      const [rowA, rowB] = [players[a], players[b]];
      if (!rowA || !rowB || isTransfer(rowA) || isTransfer(rowB)) return [];
      const { own, other } = scoreOf(game, rowA.asFirstDraft);
      return [
        {
          id: String(game.id),
          season: game.season,
          number: game.number,
          playedAt: game.playedAt,
          together: rowA.asFirstDraft === rowB.asFirstDraft,
          scoreA: own,
          scoreB: other,
          captains:
            (captainFirstDraft === a && captainSecondDraft === b) ||
            (captainFirstDraft === b && captainSecondDraft === a),
        },
      ];
    });
  const last = (list: typeof met): MeetingGame[] =>
    list.slice(0, LAST_SHOWN).map(({ captains: _, ...game }) => game);
  const asCaptains = met.filter(g => g.captains);
  return {
    against: recordOf(met.filter(g => !g.together)),
    together: recordOf(met.filter(g => g.together)),
    last: last(met),
    captains: {
      meetings: recordOf(asCaptains),
      last: last(asCaptains),
      a: captainResults(counted, a, system),
      b: captainResults(counted, b, system),
    },
  };
}
