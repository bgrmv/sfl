// The forecast of a game and its reality on one curve (GLOSSARY: Прогноз, Сила игрока,
// Экспозиция). Pure: the careers and the rows come in, percents go out.

import {
  ancientGamePoints,
  headAssistsOf,
  playerGamePoints,
  playerPointsBreakdown,
  type GameInput,
  type GamePlayerStatistic,
} from './game-metadata.js';
import {
  METADATA_DEFAULT,
  type IPlayerGameResultMetadata,
  type IPlayerMetadata,
} from './metadata.js';
import {
  accumulatePlayerSeasonMetadata,
  type SeasonGameInput,
} from './player-season-metadata.js';
import { hasPositions, type GameDuel, type GameForecast } from '@sfl/schemas';

export type ForecastSystem = 'ancient' | 'positional';

/** What the forecast needs of the career of a player in one scoring system. */
export interface CareerForm {
  /** Published games counted in the system. */
  games: number;
  /** Points of the system in those games. */
  points: number;
  /** Games with an injury among them; only the positional system knows injuries. */
  injured: number;
}

/** A player of the game: his team, his career before the game, his share of this game. */
export interface ForecastPlayer {
  teamId: string;
  form: CareerForm;
  /** The exposure of this row in this game: 1, a transfer 0.5, an injury by its half. */
  share: number;
}

/** How many games of the league mean a player is worth before his own games count. */
export const FORECAST_PRIOR_GAMES = 5;

/**
 * The scale of each system: the difference of team points that is worth 73% (one scale on the
 * logistic curve), the spread (root mean square) of that difference in the games of the league,
 * `pnpm forecast:calibrate`. ANCIENT — 7.8 over 74 games of a production copy (2026-12-24).
 * POSITIONAL — still an estimate from the rules (the ancient spread plus the role bonus, which
 * the winners gain and the losers lose): S26/27 had 4 games, too few (docs/specs/forecast.md).
 */
export const FORECAST_SCALE: Record<ForecastSystem, number> = {
  ancient: 8,
  positional: 30,
};

/** A game is 1; a game with an injury counts half (an average of the 1st and the 2nd half). */
export function exposureOf(form: CareerForm): number {
  return Math.max(0, form.games - 0.5 * form.injured);
}

/**
 * The share of a row in this game: a transfer plays one half for each team; in the positional
 * system an injury in the 1st half leaves a quarter of the game, in the 2nd three quarters.
 */
export function gameShare(
  row: Pick<GamePlayerStatistic, 'isDual' | 'injuredInHalf'>,
  system: ForecastSystem,
): number {
  if (row.isDual) return 0.5;
  if (system === 'positional' && row.injuredInHalf === 1) return 0.25;
  if (system === 'positional' && row.injuredInHalf === 2) return 0.75;
  return 1;
}

/** Points per unit of exposure of everybody: the league mean; 0 without games. */
export function leagueMean(forms: readonly CareerForm[]): number {
  let points = 0;
  let exposure = 0;
  for (const f of forms) {
    points += f.points;
    exposure += exposureOf(f);
  }
  return exposure === 0 ? 0 : points / exposure;
}

/** Expected points of the player in a whole game, pulled to the mean while he has few games. */
export function playerStrength(form: CareerForm, mean: number): number {
  return (
    (form.points + FORECAST_PRIOR_GAMES * mean) /
    (exposureOf(form) + FORECAST_PRIOR_GAMES)
  );
}

/** The percent of the first side for a difference of points: 50 at none, 1 to 99. */
export function matchPercent(diff: number, system: ForecastSystem): number {
  const p = 100 / (1 + Math.exp(-diff / FORECAST_SCALE[system]));
  return Math.min(99, Math.max(1, Math.round(p)));
}

const pair = (diff: number, system: ForecastSystem): [number, number] => {
  const a = matchPercent(diff, system);
  return [a, 100 - a];
};

/** The forecast of the two teams: the expected points of their players, on the curve. */
export function expectedPercent(
  players: readonly ForecastPlayer[],
  teamIds: readonly [string, string],
  mean: number,
  system: ForecastSystem,
): [number, number] {
  const expected = (teamId: string) =>
    players
      .filter(p => p.teamId === teamId)
      .reduce((sum, p) => sum + playerStrength(p.form, mean) * p.share, 0);
  return pair(expected(teamIds[0]) - expected(teamIds[1]), system);
}

/** The reality of the two teams: the points they made in the game, on the same curve. */
export function realPercent(
  points: readonly [number, number],
  system: ForecastSystem,
): [number, number] {
  return pair(points[0] - points[1], system);
}

/**
 * The points of each team in the game in a system (GLOSSARY: Очки игрока): ANCIENT — goals and
 * assists without own goals; POSITIONAL — with own goals and the bonus of the role, by halves
 * from S26/27; a transfer row brings the halves of its own team.
 */
export function teamGamePoints(
  game: GameInput,
  system: ForecastSystem,
): [number, number] {
  const ids = game.teams.map(t => String(t.id));
  const totals = new Map(ids.map(id => [id, 0]));
  const breakdowns = new Map<
    string,
    ReturnType<typeof playerPointsBreakdown>
  >();
  for (const row of game.statistics) {
    const playerId = String(row.playerId);
    const teamId = String(row.teamId);
    const heads = headAssistsOf(playerId, game.events, teamId);
    let points =
      system === 'ancient'
        ? ancientGamePoints(row, heads)
        : playerGamePoints(row, heads);
    if (system === 'positional') {
      if (!breakdowns.has(playerId))
        breakdowns.set(playerId, playerPointsBreakdown(game, playerId));
      for (const line of breakdowns.get(playerId)!.positional.lines) {
        if (line.kind === 'half' && line.teamId === teamId)
          points += line.points;
        if (line.kind === 'game' && !row.isDual) points += line.points;
      }
    }
    totals.set(teamId, (totals.get(teamId) ?? 0) + points);
  }
  return [totals.get(ids[0]) ?? 0, totals.get(ids[1]) ?? 0];
}

/** The form of a player in both systems. */
export type CareerForms = Record<ForecastSystem, CareerForm>;

const NO_FORM: CareerForm = { games: 0, points: 0, injured: 0 };

/** The fields of a season or a career the form is made of. */
export type CareerNumbers = Partial<Pick<IPlayerMetadata, 'totalGames'>> &
  Partial<
    Record<
      `${ForecastSystem}RatingSystem`,
      {
        totalPoints?: number;
        gamesOutcomes?: unknown[];
        gamesInjured?: unknown[];
      }
    >
  >;

/**
 * The form out of the stored numbers of a career (or of a season). The positional system counts
 * only its own games, from S26/27; ANCIENT without outcomes (stored before S10.116) counts all.
 */
export function careerFormOf(
  career: CareerNumbers | null | undefined,
  system: ForecastSystem,
): CareerForm {
  const rating = career?.[`${system}RatingSystem`];
  if (!rating) return NO_FORM;
  return {
    games:
      rating.gamesOutcomes?.length ??
      (system === 'ancient' ? (career.totalGames ?? 0) : 0),
    points: rating.totalPoints ?? 0,
    injured: rating.gamesInjured?.length ?? 0,
  };
}

/** The form after one more game: what the game adds to the career. */
export function formAfterGame(
  forms: CareerForms | undefined,
  player: IPlayerGameResultMetadata,
  metadata: SeasonGameInput['metadata'],
): CareerForms {
  const game = accumulatePlayerSeasonMetadata(METADATA_DEFAULT, player, {
    id: '',
    metadata,
  });
  const add = (system: ForecastSystem): CareerForm => {
    const before = forms?.[system] ?? NO_FORM;
    const one = careerFormOf(game, system);
    return {
      games: before.games + one.games,
      points: before.points + one.points,
      injured: before.injured + one.injured,
    };
  };
  return { ancient: add('ancient'), positional: add('positional') };
}

/** The expected percents of a game by the careers of the league before it. */
function expectedOf(
  game: Pick<GameInput, 'teams' | 'statistics'>,
  forms: ReadonlyMap<string, CareerForms>,
  system: ForecastSystem,
): [number, number] {
  const [first, second] = game.teams.map(t => String(t.id));
  return expectedPercent(
    game.statistics.map(row => ({
      teamId: String(row.teamId),
      form: forms.get(String(row.playerId))?.[system] ?? NO_FORM,
      share: gameShare(row, system),
    })),
    [first, second],
    leagueMean([...forms.values()].map(f => f[system])),
    system,
  );
}

/** The forecast of a game still ahead (S10.149): only what is expected. */
export function upcomingForecast(
  game: Pick<GameInput, 'teams' | 'statistics' | 'season'>,
  forms: ReadonlyMap<string, CareerForms>,
): NonNullable<GameDuel['expected']> {
  return {
    ancient: expectedOf(game, forms, 'ancient'),
    ...(hasPositions(game.season)
      ? { positional: expectedOf(game, forms, 'positional') }
      : {}),
  };
}

/**
 * The snapshot of the forecast of a game (GLOSSARY: Прогноз, S10.148). `forms`: the careers of
 * the whole league before the game by the id of the player, for the league mean; a player
 * without one has no history. The positional system is there from S26/27.
 */
export function gameForecast(
  game: GameInput,
  forms: ReadonlyMap<string, CareerForms>,
): GameForecast {
  const inSystem = (system: ForecastSystem) => ({
    expected: expectedOf(game, forms, system),
    real: realPercent(teamGamePoints(game, system), system),
  });
  return {
    ancient: inSystem('ancient'),
    ...(hasPositions(game.season)
      ? { positional: inSystem('positional') }
      : {}),
  };
}
