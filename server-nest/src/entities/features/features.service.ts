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
  formerFlagName,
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
      await this.carryOverRenamed();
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
      const list =
        seen[enabled && isInAudience(roles, audience) ? 'on' : 'off'];
      list.push(key);
      // A tab opened before the release knows only the former name
      const former = formerFlagName(key);
      if (former) list.push(former);
    }
    return seen;
  }

  /** The time moves only with a real change: it tells how long the feature is as it is. */
  async set(
    name: string,
    input: FeatureAudienceInput,
  ): Promise<FeatureAudienceRow> {
    const before = (await this.list()).find(
      row => row.key === name || formerFlagName(row.key) === name,
    );
    if (!before) {
      throw new BadRequestException('There is no such feature flag');
    }
    const { key } = before;
    if (FIXED_FEATURES.includes(key)) {
      throw new BadRequestException('This page stays on for the admin');
    }
    const enabled = input.enabled ?? before.enabled;
    const audience = input.audience ?? before.audience;
    if (enabled === before.enabled && audience === before.audience) {
      return before;
    }
    const changedAt = new Date();
    const former = formerFlagName(key);
    // The former name follows, so a rollback to the version before keeps the choice
    await this.model.bulkWrite(
      [key, ...(former ? [former] : [])].map(_id => ({
        updateOne: {
          filter: { _id },
          update: {
            $set: { enabled, audience, changedAt },
            $setOnInsert: { createdAt: changedAt },
          },
          upsert: _id === key,
        },
      })),
    );
    this.cache = null;
    return { key, enabled, audience, changedAt: changedAt.toISOString() };
  }

  private startOf(key: FeatureKey) {
    return { enabled: this.start[key], audience: 'EVERYONE' as const };
  }

  /**
   * The names got a prefix (S10.217): the choice of the owner goes over to the new name with its
   * times. The later change wins, so a choice made during a rollback is not lost either.
   */
  private async carryOverRenamed(): Promise<void> {
    const rows = new Map(
      (await this.model.find().lean().exec()).map(r => [String(r._id), r]),
    );
    const carried = FEATURE_KEYS.flatMap(key => {
      const former = rows.get(formerFlagName(key) ?? '');
      if (typeof former?.enabled !== 'boolean') return [];
      const row = rows.get(key);
      if (row && !(former.changedAt > row.changedAt)) return [];
      const { enabled, audience, createdAt, changedAt } = former;
      return {
        updateOne: {
          filter: { _id: key },
          update: { $set: { enabled, audience, createdAt, changedAt } },
          upsert: true,
        },
      };
    });
    if (!carried.length) return;
    await this.model.bulkWrite(carried, { ordered: false });
    this.logger.log(
      `${carried.length} feature flags carried to their new names`,
    );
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
