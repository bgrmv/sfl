import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { PERMISSION_ROLES, type PermissionRole } from '@sfl/schemas';

/** The threshold of one action set by the owner (S8.28): the key of `PERMISSIONS` → the lowest role. */
@Schema({ versionKey: false, collection: 'permissions', timestamps: true })
export class Permission {
  @Prop({ type: String })
  _id: string;

  @Prop({ type: String, enum: PERMISSION_ROLES, required: true })
  min: PermissionRole;
}

export const PermissionSchema = SchemaFactory.createForClass(Permission);
