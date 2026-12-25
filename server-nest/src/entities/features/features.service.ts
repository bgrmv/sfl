import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isInAudience } from '@sfl/domain';
import {
  type FeatureAudience,
  type FeatureAudienceRow,
  type Features,
  FIXED_FEATURES,
} from '@sfl/schemas';
import { Model } from 'mongoose';

import { FeatureFlag } from './feature-flag.schema';

/**
 * Who sees which feature (ADR 0037). Only what the owner moved is stored; the
 * other flags stay as the release of the client has them. Read once and kept in
 * memory: every visit of the site asks for it. A save resets the copy.
 */
@Injectable()
export class FeaturesService {
  private cache: Promise<FeatureAudienceRow[]> | null = null;

  constructor(
    @InjectModel(FeatureFlag.name) private readonly model: Model<FeatureFlag>,
  ) {}

  /** The flags the owner moved, by name. */
  list(): Promise<FeatureAudienceRow[]> {
    this.cache ??= this.model
      .find()
      .sort({ _id: 1 })
      .lean()
      .exec()
      .then(rows =>
        rows.map(row => ({ key: String(row._id), audience: row.audience })),
      )
      .catch(error => {
        this.cache = null;
        throw error;
      });
    return this.cache;
  }

  /** The moved flags as a person with these roles sees them. */
  async seenBy(roles: readonly string[]): Promise<Features> {
    const seen: Features = { on: [], off: [] };
    for (const { key, audience } of await this.list()) {
      if (audience)
        seen[isInAudience(roles, audience) ? 'on' : 'off'].push(key);
    }
    return seen;
  }

  /** null gives the flag back to the release. */
  async set(
    key: string,
    audience: FeatureAudience | null,
  ): Promise<FeatureAudienceRow> {
    if (FIXED_FEATURES.includes(key)) {
      throw new BadRequestException('This page stays on for the admin');
    }
    if (audience) {
      await this.model
        .updateOne({ _id: key }, { $set: { audience } }, { upsert: true })
        .exec();
    } else {
      await this.model.deleteOne({ _id: key }).exec();
    }
    this.cache = null;
    return { key, audience };
  }
}
