import {
  FORECAST_SCALE,
  expectedPercent,
  playerStrength,
  realPercent,
  type CareerForm,
  type ForecastPlayer,
} from '@sfl/domain';
import type { RatingSystemName } from '@shared/store/rating-system.store';

interface ExamplePlayer {
  name: string;
  /** The previous season and the games of this one: games, points, games with an injury. */
  known: CareerForm;
  /** His share of this game: 1, a transfer 0.5. */
  share: number;
  strength: number;
}

/** A made-up league with a mean of 1.5 points per game: one example for the rules page. */
const MEAN = 1.5;
const SQUADS: {
  name: string;
  players: [string, CareerForm, number][];
  made: number;
}[] = [
  {
    name: 'Team Falcon',
    players: [
      ['Falcon', { games: 60, points: 150, injured: 0 }, 1],
      ['Wolf', { games: 40, points: 80, injured: 2 }, 1],
      ['Lynx', { games: 2, points: 6, injured: 0 }, 1],
      ['Ghost (transfer)', { games: 30, points: 30, injured: 0 }, 0.5],
    ],
    made: 5,
  },
  {
    name: 'Team Tank',
    players: [
      ['Tank', { games: 50, points: 60, injured: 0 }, 1],
      ['Pike', { games: 20, points: 20, injured: 0 }, 1],
      ['Vega', { games: 0, points: 0, injured: 0 }, 1],
      ['Ghost (transfer)', { games: 30, points: 30, injured: 0 }, 0.5],
    ],
    made: 8,
  },
];

/**
 * The forecast counted step by step on a small example (GLOSSARY: Прогноз): the strength of each
 * player, the expected points of each team, the expected and the real percent.
 */
export function forecastExample(system: RatingSystemName) {
  const key = system === 'Positional' ? 'positional' : 'ancient';
  const teams = SQUADS.map(s => {
    const players: ExamplePlayer[] = s.players.map(([name, known, share]) => ({
      name,
      known,
      share,
      strength: playerStrength(known, MEAN),
    }));
    return {
      name: s.name,
      players,
      expectedPoints: players.reduce((sum, p) => sum + p.strength * p.share, 0),
      made: s.made,
    };
  });
  const forecast: ForecastPlayer[] = teams.flatMap(t =>
    t.players.map(p => ({ teamId: t.name, form: p.known, share: p.share })),
  );
  return {
    mean: MEAN,
    scale: FORECAST_SCALE[key],
    teams,
    expected: expectedPercent(
      forecast,
      [teams[0].name, teams[1].name],
      MEAN,
      key,
    ),
    real: realPercent([teams[0].made, teams[1].made], key),
  };
}
