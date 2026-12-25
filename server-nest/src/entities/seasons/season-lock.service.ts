import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { seasonLabel } from '@sfl/domain';
import { ClientSession, Model } from 'mongoose';

import { SEASON_CLOSING, SeasonClosingDoc } from './season-closing.schema';

/** Keeps a closed season as it is (S10.140): asked before every write of its data. */
@Injectable()
export class SeasonLockService {
  constructor(
    @InjectModel(SEASON_CLOSING)
    private readonly model: Model<SeasonClosingDoc>,
  ) {}

  /**
   * 409 for a closed season. In a transaction the record is touched, not only read: a closing at
   * the same moment conflicts with the write instead of missing it. A season whose closing was
   * never begun has no record, and it cannot be closed before one appears.
   */
  async assertOpen(season: number, session?: ClientSession): Promise<void> {
    const found = session
      ? await this.model
          .findOneAndUpdate({ _id: season }, { $inc: { touched: 1 } })
          .session(session)
          .select('closedAt')
          .lean()
          .exec()
      : await this.model.findById(season).select('closedAt').lean().exec();
    if (found?.closedAt) {
      throw new ConflictException(
        `Season ${seasonLabel(season)} is closed: open it again to change it`,
      );
    }
  }
}
