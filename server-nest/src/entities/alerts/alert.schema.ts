import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** An alert that was sent and is not over yet (S13.18): a restart does not send it again. */
@Schema({ versionKey: false, collection: 'alerts' })
export class Alert {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Date, required: true })
  since: Date;
}

export const AlertSchema = SchemaFactory.createForClass(Alert);
