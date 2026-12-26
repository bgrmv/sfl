import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Preferences } from '@sfl/schemas';

/** How the pages open for the person (S10.169); a field that is not there: as the site does. */
@Schema({ _id: false, versionKey: false })
export class UserPreferences {
  @Prop({ type: String })
  season?: string;

  @Prop({ type: String })
  view?: string;

  @Prop({ type: String })
  values?: string;

  @Prop({ type: String })
  system?: string;

  @Prop({ type: String })
  theme?: string;

  @Prop({ type: String })
  language?: string;

  @Prop({ type: Number })
  lastSeason?: number;
}

export const UserPreferencesSchema =
  SchemaFactory.createForClass(UserPreferences);

/** The stored preferences as the API shows them: only what is chosen. */
export const preferencesOf = (stored?: UserPreferences): Preferences =>
  Object.fromEntries(
    (
      [
        'season',
        'view',
        'values',
        'system',
        'theme',
        'language',
        'lastSeason',
      ] as const
    )
      .filter(key => stored?.[key] != null)
      .map(key => [key, stored[key]]),
  );
