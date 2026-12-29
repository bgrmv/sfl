import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { VISIT_SECTIONS, type VisitSection } from '@sfl/schemas';

const DAY = 24 * 3600;
/** A season can be compared with the one before it. */
const KEPT_DAYS = 2 * 366;

/**
 * One section of the site over one day (S9.4, ADR 0046): sums only. Nothing that leads to a
 * visitor may be added here: no id, address, browser or moment, and not which player was opened.
 */
@Schema({ versionKey: false, collection: 'visits' })
export class Visit {
  /** The midnight in UTC of the day in Riga (`leagueDay`). */
  @Prop({ type: Date, required: true })
  day: Date;

  @Prop({ type: String, enum: VISIT_SECTIONS, required: true })
  section: VisitSection;

  @Prop({ type: Number, required: true })
  opens: number;

  @Prop({ type: Number, required: true })
  seconds: number;
}

export const VisitSchema = SchemaFactory.createForClass(Visit);
VisitSchema.index({ day: 1, section: 1 }, { unique: true });
VisitSchema.index({ day: -1 }, { expireAfterSeconds: KEPT_DAYS * DAY });
