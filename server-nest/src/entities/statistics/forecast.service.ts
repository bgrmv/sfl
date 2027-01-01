import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  CareerForms,
  forecastsOf,
  formsBefore,
  isUpset,
  PlayedGame,
} from '@sfl/domain';
import type { GameForecast } from '@sfl/schemas';
import { ClientSession, Model, Types } from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import { EnumGameStatus, Game, IGame } from '../games/game.schema';
import { LEAGUE_GAMES } from '../games/league-games';

type Place = Pick<PlayedGame, 'season' | 'number'>;
type StoredGame = PlayedGame & {
  _id: Types.ObjectId;
  metadata?: { forecast?: GameForecast };
};

export interface ForecastReport {
  /** Published games of the league that were looked at. */
  games: number;
  /** Games without a forecast, and games whose stored one is not what it should be. */
  missing: number;
  outdated: number;
  gamesChanged: number;
  /** Games with a winner, and the unexpected wins among them (GLOSSARY). */
  won: number;
  upsets: number;
  /** Wins with 40% and 45% or less: whether another threshold would find more. */
  upTo40: number;
  upTo45: number;
  /** Games without calculated metadata: `recalculate-games` first. */
  skipped: { gameId: string; season: number; number: number }[];
}

/**
 * The forecasts stored in the games (S10.148, S10.236). A forecast knows the previous season and
 * the games of its own season before it, so it depends on the published games and not on the day
 * of the publication: when a game appears or goes, the ones after it are counted again.
 */
@Injectable()
export class ForecastService {
  constructor(@InjectModel(Game.name) private gameModel: Model<IGame>) {}

  /** What the league knows before a game: the last season and this one. */
  async formsBefore(place: Place): Promise<Map<string, CareerForms>> {
    const games = await this.read({
      season: { $in: [place.season - 1, place.season] },
    });
    return formsBefore(place, games);
  }

  /** The game at `place` was published or taken back: it and the games that knew of it. */
  async refreshFrom(place: Place, session?: ClientSession): Promise<void> {
    const games = await this.read(
      { season: { $gte: place.season - 1, $lte: place.season + 1 } },
      session,
    );
    await this.write(
      games,
      {
        apply: true,
        // The season before is only read: its own previous one is not among these games
        concerns: g =>
          g.season > place.season ||
          (g.season === place.season && g.number >= place.number),
      },
      session,
    );
  }

  /** Every game of the league; `onlyMissing`: a stored forecast stays as it is. */
  async recalculate(options: {
    apply: boolean;
    onlyMissing?: boolean;
  }): Promise<ForecastReport> {
    return this.write(await this.read({}), options);
  }

  private async read(
    filter: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<StoredGame[]> {
    return (await this.gameModel
      .find(
        {
          ...LEAGUE_GAMES,
          ...filter,
          status: EnumGameStatus.Published,
          deletedAt: null,
        },
        {
          season: 1,
          number: 1,
          teams: 1,
          statistics: 1,
          events: 1,
          halfTimeAfter: 1,
          metadata: 1,
        },
      )
      .sort({ season: 1, number: 1 })
      .session(session ?? null)
      .lean()
      .exec()) as unknown as StoredGame[];
  }

  private async write(
    games: StoredGame[],
    {
      apply,
      onlyMissing = false,
      concerns = () => true,
    }: {
      apply: boolean;
      onlyMissing?: boolean;
      concerns?: (game: StoredGame) => boolean;
    },
    session?: ClientSession,
  ): Promise<ForecastReport> {
    const report: ForecastReport = {
      games: games.length,
      missing: 0,
      outdated: 0,
      gamesChanged: 0,
      won: 0,
      upsets: 0,
      upTo40: 0,
      upTo45: 0,
      skipped: [],
    };
    const planned: { id: Types.ObjectId; forecast: GameForecast }[] = [];
    forecastsOf(games).forEach((forecast, i) => {
      const game = games[i];
      if (!concerns(game)) return;
      if (!forecast) {
        report.skipped.push({
          gameId: String(game._id),
          season: game.season,
          number: game.number,
        });
        return;
      }
      if (forecast.winnerExpected !== undefined) {
        report.won += 1;
        report.upTo40 += +(forecast.winnerExpected <= 40);
        report.upTo45 += +(forecast.winnerExpected <= 45);
      }
      if (isUpset(forecast.winnerExpected)) report.upsets += 1;
      const stored = game.metadata?.forecast;
      if (!stored) report.missing += 1;
      else if (onlyMissing || isDeepStrictEqual(stored, forecast)) return;
      else report.outdated += 1;
      planned.push({ id: game._id, forecast });
    });

    if (apply && planned.length) {
      const written = await this.gameModel.collection.bulkWrite(
        planned.map(({ id, forecast }) => ({
          updateOne: {
            // Revoked meanwhile: a game that is not published has no forecast
            filter: { _id: id, status: EnumGameStatus.Published },
            update: { $set: { 'metadata.forecast': forecast } },
          },
        })) as never,
        { ordered: false, session },
      );
      report.gamesChanged = written.modifiedCount;
    }
    return report;
  }
}
