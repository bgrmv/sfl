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
  type FeatureAudienceInput,
  type FeatureAudienceRow,
  type FeatureKey,
  type Features,
  FIXED_FEATURES,
  PROD_FEATURES,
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
      await this.splitOldRows();
      const now = new Date();
      const { upsertedCount } = await this.model.bulkWrite(
        FEATURE_KEYS.map(key => ({
          updateOne: {
            filter: { _id: key },
            update: {
              $setOnInsert: {
                ...this.startOf(key),
                createdAt: now,
                changedAt: now,
              },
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
        const stored = new Map(rows.map(r => [String(r._id), r]));
        return FEATURE_KEYS.map(key => {
          const row = stored.get(key);
          // A row the start could not bring to the new form counts as missing
          if (typeof row?.enabled !== 'boolean')
            return { key, ...this.startOf(key), changedAt: null };
          return {
            key,
            enabled: row.enabled,
            audience: row.audience,
            changedAt: row.changedAt?.toISOString() ?? null,
          };
        });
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
    for (const { key, enabled, audience } of await this.list()) {
      seen[enabled && isInAudience(roles, audience) ? 'on' : 'off'].push(key);
    }
    return seen;
  }

  /** The time moves only with a real change: it tells how long the feature is as it is. */
  async set(
    key: string,
    input: FeatureAudienceInput,
  ): Promise<FeatureAudienceRow> {
    const before = (await this.list()).find(row => row.key === key);
    if (!before) {
      throw new BadRequestException('There is no such feature flag');
    }
    if (FIXED_FEATURES.includes(key)) {
      throw new BadRequestException('This page stays on for the admin');
    }
    const enabled = input.enabled ?? before.enabled;
    const audience = input.audience ?? before.audience;
    if (enabled === before.enabled && audience === before.audience) {
      return before;
    }
    const changedAt = new Date();
    await this.model
      .updateOne(
        { _id: key },
        {
          $set: { enabled, audience, changedAt },
          $setOnInsert: { createdAt: changedAt },
        },
        { upsert: true },
      )
      .exec();
    this.cache = null;
    return { key, enabled, audience, changedAt: changedAt.toISOString() };
  }

  private startOf(key: FeatureKey) {
    return { enabled: this.start[key], audience: 'EVERYONE' as const };
  }

  /** S8.29 kept only an audience, with NOBODY for off: the switch now stands apart. */
  private async splitOldRows(): Promise<void> {
    await this.model.collection.updateMany({ enabled: { $exists: false } }, [
      {
        $set: {
          enabled: { $ne: ['$audience', 'NOBODY'] },
          audience: {
            $cond: [{ $eq: ['$audience', 'NOBODY'] }, 'EVERYONE', '$audience'],
          },
          changedAt: { $ifNull: ['$updatedAt', '$$NOW'] },
        },
      },
      { $unset: 'updatedAt' },
    ]);
  }
}
