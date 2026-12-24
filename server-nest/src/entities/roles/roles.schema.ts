import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { EnumRole } from './constants';

@Schema({
  versionKey: false,
  toObject: {
    transform: (_doc, ret: Record<string, any>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
  toJSON: {
    transform: (_doc, ret: Record<string, any>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
})
export class Role {
  @ApiProperty({
    type: String,
    enum: EnumRole,
    uniqueItems: true,
    examples: Object.values(EnumRole),
  })
  @Prop({ type: String, enum: EnumRole, required: true, unique: true })
  name: string;

  @ApiProperty()
  @Prop()
  description?: string;

  /**
   * Counts the removals of an admin (S13.14): every one writes here, so that two
   * at the same time conflict and the second sees what the first has done.
   */
  @Prop({ type: Number, select: false })
  removals?: number;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
