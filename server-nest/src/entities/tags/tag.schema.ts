import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { tagSlug } from '@sfl/domain';

/** A tag of the league (GLOSSARY: Tag, ADR 0033). Who uses it keeps its id in `tagIds`. */
@Schema({ versionKey: false, timestamps: true })
export class Tag {
  @Prop({ type: String, required: true })
  label: string;

  @Prop({ type: [String], default: [] })
  aliases: string[];

  @Prop({ type: String, default: '' })
  description: string;

  /**
   * The label and the aliases without case. One unique index over the list: a name leads to
   * one tag, whether it is its label or an alias.
   */
  @Prop({ type: [String], required: true })
  names: string[];
}

export const TagSchema = SchemaFactory.createForClass(Tag);
TagSchema.index({ names: 1 }, { unique: true });

export const namesOf = (label: string, aliases: readonly string[]) => [
  ...new Set([label, ...aliases].map(tagSlug)),
];
