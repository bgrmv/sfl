import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  EnumPlayerStatus,
  PLAYER_NOTE_MAX,
  PLAYER_START_YEAR_MIN,
  isValidPosition,
} from '@sfl/schemas';
import { z } from 'zod';

export const RecalculateSeasonDTO = z.object({
  seasonId: z.number().int().min(2010),
  playerIds: z.array(z.string().trim().min(1)).min(1),
});

// `apply` is the explicit flag to write the calculated values (S3.27);
// without it the endpoint only reports the differences.
export const RecalculateFullSeasonDTO = z.object({
  seasonId: z.number().int().min(2010),
  apply: z.boolean().default(false),
});

export type RecalculateFullSeasonDTOOutput = z.output<
  typeof RecalculateFullSeasonDTO
>;

export type RecalculateSeasonDTOInput = z.input<typeof RecalculateSeasonDTO>;
export type RecalculateSeasonDTOOutput = z.output<typeof RecalculateSeasonDTO>;

// `YYYY-MM-DD`, not before 1900 and not in the future; stored as midnight UTC
const birthDateSchema = z.iso
  .date()
  .transform(day => new Date(`${day}T00:00:00.000Z`))
  .refine(
    date =>
      date.getTime() >= Date.UTC(1900, 0, 1) && date.getTime() <= Date.now(),
    'A birth date between 1900 and today',
  );

// Who keeps players only: tells namesakes apart (S10.106)
const noteSchema = z.string().trim().max(PLAYER_NOTE_MAX);

// The first calendar year in the league (S10.184); the current year is read at the request
const startYearSchema = z
  .number()
  .int()
  .min(PLAYER_START_YEAR_MIN)
  .refine(
    year => year <= new Date().getUTCFullYear(),
    'A year that has already begun',
  );

// Whitelist of what PATCH /players/:id may change (S8.9). Other keys in the body
// (`roles`, `password`, `id`, `metadata`, ...) are dropped by the schema.
// The user to update is taken from the player, never from the body.
export const UpdatePlayerDTO = z
  .object({
    // `null` takes it away: a nickname is not required (S10.218)
    nickname: z.string().trim().min(1).nullable().optional(),
    // `null` takes the number, the position or the year away (S10.184)
    number: z.number().int().min(1).max(999).nullable().optional(),
    note: noteSchema.optional(),
    startYear: startYearSchema.nullable().optional(),
    status: z.enum(EnumPlayerStatus).optional(),
    position: z.enum(EnumPlayerPosition).nullable().optional(),
    // `null` clears the direction; a direction is sent together with its role
    positionDetail: z.enum(EnumPlayerPositionDetail).nullable().optional(),
    user: z
      .object({
        // The Google address of the person (S8.19); `null` takes it away
        email: z.email().trim().toLowerCase().nullable().optional(),
        // Not emptied: a footballer keeps a name and a surname (S10.106)
        name: z.string().trim().min(1).max(60).optional(),
        surname: z.string().trim().min(1).max(60).optional(),
        // At the request of the person (S10.168, S10.218)
        surnameHidden: z.boolean().optional(),
        nicknameHidden: z.boolean().optional(),
        // `null` clears the value: many dates are lost for good (S3.33)
        birthDate: birthDateSchema.nullable().optional(),
        country: z
          .string()
          .regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2, upper case')
          .nullable()
          .optional(),
      })
      .optional(),
  })
  .refine(body => isValidPosition(body.position, body.positionDetail), {
    message: 'The direction does not belong to the role',
    path: ['positionDetail'],
  });

export type UpdatePlayerDTOOutput = z.output<typeof UpdatePlayerDTO>;

// POST /players: players are created together with their users
export const CreatePlayersDTO = z.object({
  players: z
    .array(
      z
        .object({
          nickname: z.string().trim().min(1).optional(),
          number: z.number().int().min(1).max(999).optional(),
          note: noteSchema.optional(),
          position: z.enum(EnumPlayerPosition).optional(),
          positionDetail: z.enum(EnumPlayerPositionDetail).optional(),
          startYear: startYearSchema.optional(),
          user: z.object({
            // The Google address of the person (S8.19); without it, no account yet
            email: z.email().trim().toLowerCase().optional(),
            // A footballer is a person with a name and a surname (owner 19.12.2026, S10.106)
            name: z
              .string()
              .trim()
              .min(1, 'The first name is required')
              .max(60),
            surname: z
              .string()
              .trim()
              .min(1, 'The last name is required')
              .max(60),
            surnameHidden: z.boolean().optional(),
            nicknameHidden: z.boolean().optional(),
            birthDate: birthDateSchema.optional(),
          }),
        })
        .refine(body => isValidPosition(body.position, body.positionDetail), {
          message: 'The direction does not belong to the role',
          path: ['positionDetail'],
        }),
    )
    .min(1)
    .max(100),
});

export type CreatePlayersDTOOutput = z.output<typeof CreatePlayersDTO>;
