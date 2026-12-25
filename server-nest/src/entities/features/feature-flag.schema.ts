import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { FEATURE_AUDIENCES, type FeatureAudience } from '@sfl/schemas';

/** One flag (S8.29, S10.171, ADR 0038): `FF_<NAME>` → on or off, who sees it, since when. */
@Schema({ versionKey: false, collection: 'features' })
export class FeatureFlag {
  @Prop({ type: String })
  _id: string;

  @Prop({ type: Boolean, required: true })
  enabled: boolean;

  @Prop({ type: String, enum: FEATURE_AUDIENCES, required: true })
  audience: FeatureAudience;

  /** When the flag entered the database. */
  @Prop({ type: Date })
  createdAt: Date;

  /** The last change of the switch or of the audience, at first the entry itself. */
  @Prop({ type: Date })
  changedAt: Date;
}

export const FeatureFlagSchema = SchemaFactory.createForClass(FeatureFlag);
