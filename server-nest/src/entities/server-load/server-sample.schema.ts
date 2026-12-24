import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

const DAY = 24 * 3600;
/** Longer than the longest range of the page, a month. */
const KEPT_DAYS = 31;

/** The load of the machine over a minute: shares 0..100 and bytes a second (S9.3). */
@Schema({ versionKey: false, collection: 'serverload' })
export class ServerSample {
  @Prop({ type: Date, required: true })
  at: Date;

  /** The mean since the sample before. */
  @Prop({ type: Number, required: true })
  cpu: number;

  @Prop({ type: Number, required: true })
  memory: number;

  @Prop({ type: Number, required: true })
  disk: number;

  /** The network of the container: a container does not see the one of the machine. */
  @Prop({ type: Number, required: true })
  netIn: number;

  @Prop({ type: Number, required: true })
  netOut: number;

  @Prop({ type: Number, required: true })
  diskRead: number;

  @Prop({ type: Number, required: true })
  diskWrite: number;
}

export const ServerSampleSchema = SchemaFactory.createForClass(ServerSample);
ServerSampleSchema.index({ at: 1 }, { expireAfterSeconds: KEPT_DAYS * DAY });
