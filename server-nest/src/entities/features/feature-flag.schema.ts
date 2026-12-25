import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { FEATURE_AUDIENCES, type FeatureAudience } from '@sfl/schemas';

/** The audience of one flag moved by the owner (S8.29): `FF_<NAME>` → who sees it. */
@Schema({ versionKey: false, collection: 'features', timestamps: true })
export class FeatureFlag {
  @Prop({ type: String })
  _id: string;

  @Prop({ type: String, enum: FEATURE_AUDIENCES, required: true })
  audience: FeatureAudience;
}

export const FeatureFlagSchema = SchemaFactory.createForClass(FeatureFlag);
