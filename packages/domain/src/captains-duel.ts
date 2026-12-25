// Two captains face to face before a game (GLOSSARY: Очки капитана, Разница капитанов, S10.149).
// Pure: the games before it come in, so a played game shows what was known on its day.

import type { CaptainSide, SystemDuel } from '@sfl/schemas';
import { captainsMeetings } from './captains-tournament.js';
import { METADATA_DEFAULT } from './metadata.js';
import {
  outcomeOf,
  systemOutcomesOf,
  type RatingSystemKey,
} from './outcomes.js';
import { compareRounds, type RangeGameInput } from './player-range-metadata.js';
import { applyGame } from './player-season-metadata.js';

const FORM_GAMES = 5;

/** The bonus of a half is a fraction: the sums keep no tail of the binary fractions. */
const rounded = (n: number) => Math.round(n * 100) / 100;

/** The games of a player that the system counts, in the order played. */
function gamesOf(
  games: readonly RangeGameInput[],
  playerId: string,
  system: RatingSystemKey,
) {
  return games.flatMap(game => {
    const input = game.metadata.players?.[playerId];
    if (!input) return [];
    // No block: the game is before S26/27, the positional system does not know it
    const rating = applyGame(METADATA_DEFAULT, input, game)[
      `${system}RatingSystem`
    ];
    if (!rating) return [];
    return [
      {
        id: String(game.id),
        points: rating.totalPoints,
        outcome: outcomeOf(input, system),
        captain: input.asCaptain,
      },
    ];
  });
}

type PlayerGame = ReturnType<typeof gamesOf>[number];

/** `null`: no published games yet, which is not the same as 0 points in them. */
function sideOf(games: readonly PlayerGame[]): CaptainSide | null {
  if (!games.length) return null;
  const led = games.filter(g => g.captain);
  const sum = (list: readonly PlayerGame[]) =>
    rounded(list.reduce((total, g) => total + g.points, 0));
  const record = systemOutcomesOf(led.map(g => g.outcome));
  const outcomes = games.map(g => g.outcome);
  return {
    games: games.length,
    points: sum(games),
    captainGames: led.length,
    captainPoints: sum(led),
    won: record.totalWonGames,
    draws: record.totalDraws,
    lost: record.totalLostGames,
    rate: led.length
      ? Math.round((record.totalWonGames / led.length) * 100)
      : 0,
    form: outcomes.slice(-FORM_GAMES),
    winStreak: systemOutcomesOf(outcomes).gamesMaxWinStreak,
  };
}

/** The duel in one scoring system by the published games before it. */
export function captainsDuel(
  games: readonly RangeGameInput[],
  [first, second]: readonly [string, string],
  system: RatingSystemKey,
): SystemDuel {
  const ordered = [...games].sort(compareRounds);
  const mine = gamesOf(ordered, first, system);
  const theirs = gamesOf(ordered, second, system);
  const a = sideOf(mine);
  const b = sideOf(theirs);
  const ledIds = (list: readonly PlayerGame[]) =>
    list.filter(g => g.captain).map(g => g.id);
  return {
    a,
    b,
    difference:
      a?.captainGames && b?.captainGames
        ? rounded(a.captainPoints - b.captainPoints)
        : null,
    meetings: captainsMeetings(
      {
        captainedGamesIds: ledIds(mine),
        gamesIds: mine.map(g => g.id),
        outcomes: mine.map(g => g.outcome),
      },
      { captainedGamesIds: ledIds(theirs) },
    ),
  };
}
