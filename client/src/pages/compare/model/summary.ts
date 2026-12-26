import { PROFILE_MIN_GAMES } from '@sfl/domain';
import type { RankingRow } from '@entities/player';
import type { CaptainResults, PlayerRecord } from '@sfl/schemas';
import { gamesOf, rate } from './people-view';

type Names = readonly [string, string];

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Too few games to judge: the same threshold as in the style of a player (GLOSSARY). */
function fewGames([a, b]: Names, x: number, y: number, as = ''): string {
  const few = [
    { name: a, games: x },
    { name: b, games: y },
  ].filter(s => s.games < PROFILE_MIN_GAMES);
  if (!few.length) return '';
  const who = few
    .map(s => `${s.name} has ${s.games ? count(s.games, 'game') : 'no games'}`)
    .join(', ');
  return `${who}${as}: too early to judge.`;
}

/** The outcome of two players in words: points and goals, then the points per game. */
export function playersSummary(
  a: Pick<RankingRow, 'name' | 'pts' | 'goals' | 'days'>,
  b: Pick<RankingRow, 'name' | 'pts' | 'goals' | 'days'>,
): string {
  const pts = a.pts - b.pts;
  const goals = a.goals - b.goals;
  const leader = (diff: number) => (diff > 0 ? a.name : b.name);
  const by = (diff: number, one: string) => count(Math.abs(diff), one);

  const first =
    !pts && !goals
      ? 'Level on points and goals.'
      : !pts
        ? `Level on points, ${leader(goals)} leads by ${by(goals, 'goal')}.`
        : !goals
          ? `${leader(pts)} leads by ${by(pts, 'point')}, level on goals.`
          : pts > 0 === goals > 0
            ? `${leader(pts)} leads by ${by(pts, 'point')} and ${by(goals, 'goal')}.`
            : `${leader(pts)} leads by ${by(pts, 'point')}, ${leader(goals)} by ${by(goals, 'goal')}.`;

  const few = fewGames([a.name, b.name], a.days, b.days);
  if (few) return `${first} ${few}`;

  // Only when it adds something: the leader on points usually leads per game too
  const perGame = a.pts / a.days - b.pts / b.days;
  return perGame && (!pts || perGame > 0 !== pts > 0)
    ? `${first} ${leader(perGame)} makes more points per game.`
    : first;
}

/** The outcome of two captains in words: the win rate, then their meetings. */
export function captainsSummary(
  [a, b]: Names,
  results: { a: CaptainResults; b: CaptainResults; meetings: PlayerRecord },
): string {
  const [x, y] = [results.a, results.b].map(gamesOf);
  const [rateA, rateB] = [results.a, results.b].map(c =>
    rate(c.first.won + c.second.won, gamesOf(c)),
  );
  const parts: string[] = [];
  if (rateA !== null && rateB !== null)
    parts.push(
      rateA === rateB
        ? `Level on win rate as captain: ${rateA}% each.`
        : rateA > rateB
          ? `${a} wins more often as captain: ${rateA}% against ${rateB}%.`
          : `${b} wins more often as captain: ${rateB}% against ${rateA}%.`,
    );

  const { games, won, lost } = results.meetings;
  parts.push(
    !games
      ? 'They have not met as captains.'
      : won === lost
        ? `Level against each other in ${count(games, 'game')}.`
        : `${won > lost ? a : b} leads ${Math.max(won, lost)}–${Math.min(won, lost)} against each other.`,
  );
  const few = fewGames([a, b], x, y, ' as captain');
  if (few) parts.push(few);
  return parts.join(' ');
}
