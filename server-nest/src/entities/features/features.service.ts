import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isInAudience } from '@sfl/domain';
import {
  DEV_FEATURES,
  FEATURE_KEYS,
  type FeatureAudience,
  type FeatureAudienceRow,
  type FeatureKey,
  type Features,
  FIXED_FEATURES,
  PROD_FEATURES,
  startAudience,
} from '@sfl/schemas';
import { Model } from 'mongoose';

import { FeatureFlag } from './feature-flag.schema';

/**
 * Who sees which feature (ADR 0038): every flag of the catalog has its row in the
 * database, and only the site changes it. A flag the database has not met yet
 * enters at the start of the server with the value of the release. Read once and
 * kept in memory: every visit of the site asks for it. A save resets the copy.
 */
@Injectable()
export class FeaturesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(FeaturesService.name);
  private readonly start =
    process.env.NODE_ENV === 'production' ? PROD_FEATURES : DEV_FEATURES;
  private cache: Promise<FeatureAudienceRow[]> | null = null;

  constructor(
    @InjectModel(FeatureFlag.name) private readonly model: Model<FeatureFlag>,
  ) {}

  /** The site works without the rows (`list` fills the gaps), so a failure only warns. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      const { upsertedCount } = await this.model.bulkWrite(
        FEATURE_KEYS.map(key => ({
          updateOne: {
            filter: { _id: key },
            update: {
              $setOnInsert: { audience: startAudience(this.start[key]) },
            },
            upsert: true,
          },
        })),
        { ordered: false },
      );
      this.cache = null;
      if (upsertedCount)
        this.logger.log(`${upsertedCount} new feature flags in the database`);
    } catch (error) {
      this.logger.warn(`Feature flags are not written: ${String(error)}`);
    }
  }

  /** Every flag of the catalog; a flag that has left it stays in the database unseen. */
  list(): Promise<FeatureAudienceRow[]> {
    this.cache ??= this.model
      .find()
      .lean()
      .exec()
      .then(rows => {
        const stored = new Map(rows.map(r => [String(r._id), r.audience]));
        return FEATURE_KEYS.map(key => ({
          key,
          audience: stored.get(key) ?? startAudience(this.start[key]),
        }));
      })
      .catch(error => {
        this.cache = null;
        throw error;
      });
    return this.cache;
  }

  /** The flags as a person with these roles sees them. */
  async seenBy(roles: readonly string[]): Promise<Features> {
    const seen: Features = { on: [], off: [] };
    for (const { key, audience } of await this.list()) {
      seen[isInAudience(roles, audience) ? 'on' : 'off'].push(key);
    }
    return seen;
  }

  async set(
    key: string,
    audience: FeatureAudience,
  ): Promise<FeatureAudienceRow> {
    if (!FEATURE_KEYS.includes(key as FeatureKey)) {
      throw new BadRequestException('There is no such feature flag');
    }
    if (FIXED_FEATURES.includes(key)) {
      throw new BadRequestException('This page stays on for the admin');
    }
    await this.model
      .updateOne({ _id: key }, { $set: { audience } }, { upsert: true })
      .exec();
    this.cache = null;
    return { key, audience };
  }
}
