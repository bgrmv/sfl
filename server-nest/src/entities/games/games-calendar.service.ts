import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import {
  gamesCalendar,
  gamesCalendarSeasons,
  nextCalendarGame,
  type CalendarGame,
} from '@sfl/domain';
import { Model } from 'mongoose';
import { clientUrl } from 'src/shared/utils/client-url';

import { EnumGameStatus, Game, IGame } from './game.schema';

/** The games for the calendar of a person (S10.185): only published games and skipped weeks are read. */
@Injectable()
export class GamesCalendarService {
  constructor(
    @InjectModel(Game.name) private readonly gameModel: Model<IGame>,
    private readonly config: ConfigService,
  ) {}

  async all(today = new Date()) {
    return gamesCalendar(
      await this.games(today),
      today,
      clientUrl(this.config),
    );
  }

  async next(today = new Date()) {
    return nextCalendarGame(
      await this.games(today),
      today,
      clientUrl(this.config),
    );
  }

  private async games(today: Date): Promise<CalendarGame[]> {
    const saved = await this.gameModel
      .find(
        {
          season: { $in: gamesCalendarSeasons(today) },
          status: { $in: [EnumGameStatus.Published, EnumGameStatus.Skipped] },
          deletedAt: null,
        },
        { season: 1, number: 1, status: 1, skipReason: 1, 'metadata.score': 1 },
      )
      .lean()
      .exec();
    return saved.map(g => ({
      season: g.season,
      number: g.number,
      status: g.status === EnumGameStatus.Skipped ? 'skipped' : 'published',
      score: g.metadata?.score,
      reason: g.skipReason,
    }));
  }
}
