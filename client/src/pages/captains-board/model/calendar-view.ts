import {
  captainsTournament,
  playoffSize,
  projectRegularStage,
  regularStage,
  saturdaysCheck,
  saturdaysOfSeason,
} from '@sfl/domain';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { dayText, utcDay } from '@shared/lib/dates';
import {
  roundName,
  setupOf,
  type TournamentInput,
} from '@features/captains-next';

export interface CalendarInput extends TournamentInput {
  season: number;
  /** The skipped weeks of the season; null: they did not load, so nothing is said about them. */
  skipped: readonly { number: number }[] | null;
}

export interface PlayedRow {
  /** The place in the queue; a match of the play-off is named by its round. */
  label: string;
  firstId: string;
  secondId: string;
  first: string;
  second: string;
  score: string;
  winner: 'first' | 'second' | null;
  /** The number of the game in the season, for its link. */
  game: number;
}

export interface AheadRow {
  order: number;
  firstId: string;
  secondId: string;
  first: string;
  second: string;
  /** From the calendar of the organizer, not from the rule of the pairs. */
  planned: boolean;
  /** More games than Saturdays left: this one does not fit into the season. */
  late: boolean;
}

/**
 * The approximate calendar of the captains tournament (S10.137): the games played with their
 * results, then who would play whom if every Saturday took the first suggestion.
 */
export function calendarView(input: CalendarInput) {
  const { games, players, current, season, skipped } = input;
  const setup = setupOf(input);
  const { pool, regularGames, calendar } = setup;
  const regular = regularStage(setup.games, regularGames);
  const { playoff } = captainsTournament(setup.games, pool, { regularGames });
  const names = new Map(players.map(p => [p.id, p.displayName]));
  const name = (id: string) => names.get(id) ?? LEAGUE_TEXTS().unknown;

  const byNumber = new Map(setup.games.map(g => [g.number, g]));
  const matches = playoff.rounds.flatMap(r =>
    r.matches.map(m => ({ round: roundName(r.name), match: m })),
  );
  const row = (label: string, g: (typeof regular)[number]): PlayedRow => ({
    label,
    firstId: g.first,
    secondId: g.second,
    first: name(g.first),
    second: name(g.second),
    score: `${g.scoreFirst}:${g.scoreSecond}`,
    winner:
      g.scoreFirst > g.scoreSecond
        ? 'first'
        : g.scoreFirst < g.scoreSecond
          ? 'second'
          : null,
    game: g.number,
  });
  const played = [
    ...regular.map((g, i) => row(String(i + 1), g)),
    ...matches
      .flatMap(({ round, match }) => {
        const g = match.game && byNumber.get(match.game.number);
        return g ? [row(round, g)] : [];
      })
      .sort((a, b) => a.game - b.game),
  ];

  const projected = current
    ? projectRegularStage(setup.games, pool, { regularGames, calendar })
    : [];
  // Until the stage is over the bracket has only who already played, so its size is counted ahead
  const captains = new Set(
    [...regular, ...projected].flatMap(g => [g.first, g.second]),
  ).size;
  const playoffLeft = projected.length
    ? Math.max(0, playoffSize(captains) - 1)
    : current
      ? matches.filter(m => !m.match.winner).length
      : 0;
  const saturdays =
    current && skipped
      ? saturdaysCheck(season, {
          published: games
            .filter(g => g.status === 'published')
            .map(g => g.number),
          skipped: skipped.map(w => w.number),
          regularLeft: projected.length,
          playoffLeft,
        })
      : null;
  // The play-off keeps its Saturdays, so the last games of the regular stage fall out
  const fit = projected.length - (saturdays?.short ?? 0);
  const ahead = projected.map((g, i): AheadRow => ({
    order: g.order,
    firstId: g.first,
    secondId: g.second,
    first: name(g.first),
    second: name(g.second),
    planned: g.calendar !== null,
    late: i >= fit,
  }));
  const days = saturdaysOfSeason(season);
  return {
    played,
    ahead,
    playoffLeft,
    saturdays,
    /** The days without a game, in order. */
    skipped: [...(skipped ?? [])]
      .sort((a, b) => a.number - b.number)
      .flatMap(w => {
        const day = days[w.number - 1];
        return day ? [dayText(utcDay(day))] : [];
      }),
  };
}
