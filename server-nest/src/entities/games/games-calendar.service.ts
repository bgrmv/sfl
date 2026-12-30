import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import {
  GAME_HOURS,
  gamesCalendar,
  gamesCalendarSeasons,
  nextCalendarGame,
  type CalendarGame,
  type CalendarTexts,
} from '@sfl/domain';
import type { FeatureKey } from '@sfl/schemas';
import { Model } from 'mongoose';
import { siteUrl } from 'src/shared/utils/client-url';

import { FeaturesService } from '../features/features.service';
import { EnumGameStatus, Game, IGame } from './game.schema';
import { LEAGUE_GAMES } from './league-games';
import { refusal } from 'src/shared/utils/refusal';

/** The Calendar page is seen with both. */
const PAGE_FLAGS: FeatureKey[] = [
  'FF_PUBLIC_PAGE_CALENDAR',
  'FF_PUBLIC_CALENDAR_PAGE',
];

/** The games for the calendar of a person (S10.185): only published games and skipped weeks are read. */
@Injectable()
export class GamesCalendarService {
  constructor(
    @InjectModel(Game.name) private readonly gameModel: Model<IGame>,
    private readonly config: ConfigService,
    private readonly features: FeaturesService,
  ) {}

  async all(texts: CalendarTexts, today = new Date()) {
    return gamesCalendar(
      await this.games(today),
      today,
      siteUrl(this.config),
      GAME_HOURS,
      texts,
    );
  }

  async next(texts: CalendarTexts, today = new Date()) {
    return nextCalendarGame(
      await this.games(today),
      today,
      siteUrl(this.config),
      GAME_HOURS,
      texts,
    );
  }

  /**
   * The feed tells everybody where and when people meet, so the owner closes it with the page.
   * A calendar app has no sign-in: only what a guest sees counts.
   */
  private async assertOpen() {
    const { on } = await this.features.seenBy([]);
    if (!PAGE_FLAGS.every(key => on.includes(key)))
      throw new NotFoundException(refusal('CALENDAR_CLOSED'));
  }

  private async games(today: Date): Promise<CalendarGame[]> {
    await this.assertOpen();
    const saved = await this.gameModel
      .find(
        {
          ...LEAGUE_GAMES,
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
