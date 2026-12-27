import { PROFILE_MIN_GAMES } from '@sfl/domain';
import type { RankingRow } from '@entities/player';
import type { CaptainResults, PlayerRecord } from '@sfl/schemas';
import { percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { COMPARE_TEXTS } from '../i18n';
import { gamesOf, rate } from './people-view';

type Names = readonly [string, string];

/** Too few games to judge: the same threshold as in the style of a player (GLOSSARY). */
function fewGames([a, b]: Names, x: number, y: number, captains = false) {
  const few = [
    { name: a, games: x },
    { name: b, games: y },
  ].filter(s => s.games < PROFILE_MIN_GAMES);
  const t = COMPARE_TEXTS().summary;
  return few.length
    ? t.few(few.map(s => t.has(s.name, s.games)).join(', '), captains)
    : '';
}

/** The outcome of two players in words: points and goals, then the points per game. */
export function playersSummary(
  a: Pick<RankingRow, 'name' | 'pts' | 'goals' | 'days'>,
  b: Pick<RankingRow, 'name' | 'pts' | 'goals' | 'days'>,
): string {
  const pts = a.pts - b.pts;
  const goals = a.goals - b.goals;
  const leader = (diff: number) => (diff > 0 ? a.name : b.name);
  const t = COMPARE_TEXTS().summary;
  const by = {
    points: LEAGUE_TEXTS().points(Math.abs(pts)),
    goals: LEAGUE_TEXTS().goals(Math.abs(goals)),
  };

  const first =
    !pts && !goals
      ? t.level
      : !pts
        ? t.byGoals(leader(goals), by.goals)
        : !goals
          ? t.byPoints(leader(pts), by.points)
          : pts > 0 === goals > 0
            ? t.both(leader(pts), by.points, by.goals)
            : t.split(leader(pts), by.points, leader(goals), by.goals);

  const few = fewGames([a.name, b.name], a.days, b.days);
  if (few) return `${first} ${few}`;

  // Only when it adds something: the leader on points usually leads per game too
  const perGame = a.pts / a.days - b.pts / b.days;
  return perGame && (!pts || perGame > 0 !== pts > 0)
    ? `${first} ${t.perGame(leader(perGame))}`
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
  const t = COMPARE_TEXTS().summary;
  const parts: string[] = [];
  if (rateA !== null && rateB !== null) {
    const [inA, inB] = [rateA, rateB].map(r => percentText(r / 100));
    parts.push(
      rateA === rateB
        ? t.sameRate(inA)
        : rateA > rateB
          ? t.rate(a, inA, inB)
          : t.rate(b, inB, inA),
    );
  }

  const { games, won, lost } = results.meetings;
  parts.push(
    !games
      ? t.notMet
      : won === lost
        ? t.levelMeetings(games)
        : t.leadsMeetings(
            won > lost ? a : b,
            Math.max(won, lost),
            Math.min(won, lost),
          ),
  );
  const few = fewGames([a, b], x, y, true);
  if (few) parts.push(few);
  return parts.join(' ');
}
