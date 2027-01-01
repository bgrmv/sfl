// The forecast of a game and its reality on one curve (GLOSSARY: Прогноз, Сила игрока,
// Экспозиция). Pure: the forms of the players and the rows come in, percents go out.

import {
  calculateGameMetadata,
  playerPointsBreakdown,
  rowGamePoints,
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
import {
  hasPositions,
  type GameDuel,
  type GameForecast,
  type SystemForecast,
} from '@sfl/schemas';

export type ForecastSystem = 'ancient' | 'positional';

/** What the forecast needs of the games of a player over a period in one scoring system. */
export interface CareerForm {
  /** Published games counted in the system. */
  games: number;
  /** Points of the system in those games. */
  points: number;
  /** Games with an injury among them; only the positional system knows injuries. */
  injured: number;
  /** What the squads are compared by (S10.236); only a form made of games has it. */
  goals?: number;
  plusMinus?: number;
  balance?: number;
  /** Goals the team let in, in the games he played for one team only. */
  conceded?: number;
  concededGames?: number;
}

/** A player of the game: his team, his form before the game, his share of this game. */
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

/** The expected points of the two teams: the strength of the players by their share. */
export function expectedPoints(
  players: readonly ForecastPlayer[],
  teamIds: readonly [string, string],
  mean: number,
): [number, number] {
  const of = (teamId: string) =>
    players
      .filter(p => p.teamId === teamId)
      .reduce((sum, p) => sum + playerStrength(p.form, mean) * p.share, 0);
  return [of(teamIds[0]), of(teamIds[1])];
}

/** The forecast of the two teams: the expected points of their players, on the curve. */
export function expectedPercent(
  players: readonly ForecastPlayer[],
  teamIds: readonly [string, string],
  mean: number,
  system: ForecastSystem,
): [number, number] {
  const [first, second] = expectedPoints(players, teamIds, mean);
  return pair(first - second, system);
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
    let points = rowGamePoints(row, game, system === 'positional');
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

const FORM_KEYS = [
  'games',
  'points',
  'injured',
  'goals',
  'plusMinus',
  'balance',
  'conceded',
  'concededGames',
] as const;

/** Two periods of a player together: every game weighs the same. */
export function addForms(
  a: CareerForm | undefined,
  b: CareerForm | undefined,
): CareerForm {
  if (!a || !b) return a ?? b ?? NO_FORM;
  const sum: CareerForm = { ...NO_FORM };
  for (const key of FORM_KEYS) {
    if (a[key] !== undefined || b[key] !== undefined)
      sum[key] = (a[key] ?? 0) + (b[key] ?? 0);
  }
  return sum;
}

/** The form after one more game: what the game adds to the games before it. */
export function formAfterGame(
  forms: CareerForms | undefined,
  player: IPlayerGameResultMetadata,
  metadata: SeasonGameInput['metadata'],
): CareerForms {
  const game = accumulatePlayerSeasonMetadata(METADATA_DEFAULT, player, {
    id: '',
    metadata,
  });
  // Which of the goals of the game a transfer let in is unknown without the halves
  const transfer = player.asFirstDraft && player.asSecondDraft;
  const conceded = player.asFirstDraft
    ? metadata.scoreSecondDraft
    : metadata.scoreFirstDraft;
  const add = (system: ForecastSystem): CareerForm => {
    const rating = game[`${system}RatingSystem`];
    if (!rating) return forms?.[system] ?? NO_FORM;
    return addForms(forms?.[system], {
      ...careerFormOf(game, system),
      goals:
        player.totalGoalsByFoot +
        player.totalGoalsByHead +
        player.totalGoalsByPenalty,
      plusMinus: rating.plusMinus,
      balance: rating.lastResult,
      conceded: transfer ? 0 : conceded,
      concededGames: transfer ? 0 : 1,
    });
  };
  return { ancient: add('ancient'), positional: add('positional') };
}

const rounded = (value: number, digits: number) => {
  const k = 10 ** digits;
  // `+ 0`: no minus zero in the base
  return Math.round(value * k) / k + 0;
};

type Forms = ReadonlyMap<string, CareerForms>;
type Squads = Pick<GameInput, 'teams' | 'statistics'>;

function sidesOf(game: Squads, forms: Forms, system: ForecastSystem) {
  const [first, second] = game.teams.map(t => String(t.id));
  return {
    ids: [first, second] as [string, string],
    players: game.statistics.map(row => ({
      teamId: String(row.teamId),
      form: forms.get(String(row.playerId))?.[system] ?? NO_FORM,
      share: gameShare(row, system),
    })),
    league: [...forms.values()].map(f => f[system]),
  };
}

/** The expected percents of a game by the forms of the league before it. */
function expectedOf(
  game: Squads,
  forms: Forms,
  system: ForecastSystem,
): [number, number] {
  const { players, ids, league } = sidesOf(game, forms, system);
  return expectedPercent(players, ids, leagueMean(league), system);
}

/**
 * The two squads before the game side by side (GLOSSARY: Сравнение составов, S10.236): each
 * number of a player is pulled to the league mean like his strength. Goals are the sum of the
 * team, the rest is the average of its players by their share of the game.
 */
function squadsOf(
  game: Squads,
  forms: Forms,
  system: ForecastSystem,
): SystemForecast['squads'] {
  const { players, ids, league } = sidesOf(game, forms, system);
  if (!league.some(f => f.concededGames)) return undefined;
  const as = (
    value: 'goals' | 'plusMinus' | 'balance' | 'conceded',
  ): [number, number] => {
    // The same formula as the strength, with another number in the place of the points
    const formOf = (f: CareerForm): CareerForm =>
      value === 'conceded'
        ? { games: f.concededGames ?? 0, points: f.conceded ?? 0, injured: 0 }
        : { ...f, points: f[value] ?? 0 };
    const sums = expectedPoints(
      players.map(p => ({ ...p, form: formOf(p.form) })),
      ids,
      leagueMean(league.map(formOf)),
    );
    const team = (i: 0 | 1) => {
      if (value === 'goals') return rounded(sums[i], 1);
      const share = players
        .filter(p => p.teamId === ids[i])
        .reduce((sum, p) => sum + p.share, 0);
      return share ? rounded(sums[i] / share, 2) : 0;
    };
    return [team(0), team(1)];
  };
  return {
    goals: as('goals'),
    conceded: as('conceded'),
    plusMinus: as('plusMinus'),
    balance: as('balance'),
  };
}

/** The forecast of a game still ahead (S10.149): only what is expected. */
export function upcomingForecast(
  game: Pick<GameInput, 'teams' | 'statistics' | 'season'>,
  forms: Forms,
): NonNullable<GameDuel['expected']> {
  return {
    ancient: expectedOf(game, forms, 'ancient'),
    ...(hasPositions(game.season)
      ? { positional: expectedOf(game, forms, 'positional') }
      : {}),
  };
}

/**
 * How far ahead in percent the other team was for a win to be unexpected (owner, 2027-01-01):
 * 25 points, so the winner had 37% or less (GLOSSARY: Неожиданная победа).
 */
export const UPSET_GAP = 25;
/** The biggest percent of a winner that still makes the win unexpected. */
export const UPSET_MAX_EXPECTED = Math.floor((100 - UPSET_GAP) / 2);

export const isUpset = (winnerExpected: number | undefined): boolean =>
  winnerExpected !== undefined && winnerExpected <= UPSET_MAX_EXPECTED;

/**
 * The snapshot of the forecast of a game (GLOSSARY: Прогноз, S10.148, S10.236). `forms`: the
 * games of the whole league before it by the id of the player, for the league mean; a player
 * without one has no history. The positional system is there from S26/27.
 */
export function gameForecast(game: GameInput, forms: Forms): GameForecast {
  const inSystem = (system: ForecastSystem): SystemForecast => {
    const { players, ids, league } = sidesOf(game, forms, system);
    const points = expectedPoints(players, ids, leagueMean(league));
    const made = teamGamePoints(game, system);
    const squads = squadsOf(game, forms, system);
    return {
      expected: pair(points[0] - points[1], system),
      real: realPercent(made, system),
      points: {
        expected: [rounded(points[0], 1), rounded(points[1], 1)],
        real: [rounded(made[0], 1), rounded(made[1], 1)],
      },
      ...(squads ? { squads } : {}),
    };
  };
  const ancient = inSystem('ancient');
  const { scoreIsDraw, teamWon } = calculateGameMetadata(game);
  const winner = game.teams.findIndex(t => String(t.id) === String(teamWon));
  return {
    ancient,
    ...(hasPositions(game.season)
      ? { positional: inSystem('positional') }
      : {}),
    // By ANCIENT: every season has it, so the games of all of them compare (S10.236)
    ...(scoreIsDraw || winner < 0
      ? {}
      : { winnerExpected: ancient.expected[winner as 0 | 1] }),
  };
}

/** A published game as the forecasts need it. */
export type PlayedGame = GameInput & {
  season: number;
  number: number;
  metadata?:
    | (SeasonGameInput['metadata'] & {
        players?: Record<string, IPlayerGameResultMetadata>;
      })
    | null;
};

/**
 * The games of the league one by one, in the order of seasons and numbers: what was known before
 * each one is the whole previous season and the games of this one before it, every game with the
 * same weight (owner, 2027-01-01).
 */
class KnownGames {
  private season: number | null = null;
  private previous = new Map<string, CareerForms>();
  private current = new Map<string, CareerForms>();

  before(season: number): Map<string, CareerForms> {
    if (this.season !== season) {
      this.previous =
        this.season === season - 1
          ? this.current
          : new Map<string, CareerForms>();
      this.current = new Map();
      this.season = season;
    }
    const forms = new Map(this.previous);
    for (const [id, now] of this.current) {
      const then = this.previous.get(id);
      forms.set(id, {
        ancient: addForms(then?.ancient, now.ancient),
        positional: addForms(then?.positional, now.positional),
      });
    }
    return forms;
  }

  add({ metadata }: Pick<PlayedGame, 'metadata'>) {
    for (const [id, player] of Object.entries(metadata?.players ?? {})) {
      this.current.set(
        id,
        formAfterGame(this.current.get(id), player, metadata!),
      );
    }
  }
}

type Place = Pick<PlayedGame, 'season' | 'number'>;
const inOrder = (a: Place, b: Place) =>
  a.season - b.season || a.number - b.number;

/** What is known before a game of `games`, all of them published and played before it. */
export function formsBefore(
  place: Place,
  games: readonly (Place & Pick<PlayedGame, 'metadata'>)[],
): Map<string, CareerForms> {
  const known = new KnownGames();
  for (const game of [...games].sort(inOrder)) {
    if (inOrder(game, place) >= 0) break;
    known.before(game.season);
    known.add(game);
  }
  return known.before(place.season);
}

/**
 * The forecast of every published game by the games before it, in the order of the list; `null`
 * for a game without calculated metadata, which adds nothing to the next ones either.
 */
export function forecastsOf(
  games: readonly PlayedGame[],
): (GameForecast | null)[] {
  const known = new KnownGames();
  const forecasts = new Map<PlayedGame, GameForecast>();
  for (const game of [...games].sort(inOrder)) {
    const forms = known.before(game.season);
    if (!game.metadata?.players || game.teams?.length !== 2) continue;
    forecasts.set(game, gameForecast(game, forms));
    known.add(game);
  }
  return games.map(game => forecasts.get(game) ?? null);
}
