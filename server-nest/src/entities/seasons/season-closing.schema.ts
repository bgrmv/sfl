import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { SeasonResults, TournamentResult } from '@sfl/domain';
import type { SeasonCloseTaskKey } from '@sfl/schemas';

/** A task that was run or marked as not needed: who, when and why. */
export interface StoredClosingRecord {
  key: SeasonCloseTaskKey;
  skipped: boolean;
  /** The fingerprint of the games the result was made of. */
  stamp?: string | null;
  reason?: string | null;
  by: string;
  at: Date;
}

/**
 * The closing of one season (GLOSSARY: Закрытие сезона, S10.140), `_id` is the season. Ids of
 * accounts and players only: the names are made for the answer.
 */
@Schema({ versionKey: false, collection: 'seasonclosings' })
export class SeasonClosingDoc {
  @Prop({ type: Number })
  _id: number;

  /** Set: the games and the entrants of the season take no changes. */
  @Prop({ type: Date, default: null })
  closedAt: Date | null;

  @Prop({ type: String, default: null })
  closedBy: string | null;

  /** One for a task: the last thing done with it. */
  @Prop({
    type: [
      {
        _id: false,
        key: String,
        skipped: Boolean,
        stamp: String,
        reason: String,
        by: String,
        at: Date,
      },
    ],
    default: undefined,
  })
  records?: StoredClosingRecord[];

  @Prop({ type: Object, default: null })
  tournament: TournamentResult | null;

  @Prop({ type: Object, default: null })
  statistics: SeasonResults | null;

  /** Every closing and opening again. */
  @Prop({
    type: [
      { _id: false, action: String, by: String, at: Date, reason: String },
    ],
    default: undefined,
  })
  log?: {
    action: 'closed' | 'reopened';
    by: string;
    at: Date;
    reason?: string | null;
  }[];

  /** Grows with every write of a game of the season: a closing at the same moment conflicts. */
  @Prop({ type: Number })
  touched?: number;
}

export const SeasonClosingSchema =
  SchemaFactory.createForClass(SeasonClosingDoc);
/** The name of the model: the class is not called as the answer of the API. */
export const SEASON_CLOSING = 'SeasonClosing';
