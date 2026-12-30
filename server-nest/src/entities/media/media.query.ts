import { MEDIA_COVERS_MAX, MEDIA_PAGE_MAX } from '@sfl/schemas';
import { z } from 'zod';

const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Not an id');
const ids = z
  .string()
  .transform(text => text.split(',').filter(Boolean))
  .pipe(z.array(id).max(40));
const flag = z.enum(['true', 'false']).transform(value => value === 'true');

/** `GET /media/covers`: the games on the page (S15.21). */
export const mediaCoversQuerySchema = z.object({
  gameIds: z
    .string()
    .transform(text => text.split(',').filter(Boolean))
    .pipe(z.array(id).min(1).max(MEDIA_COVERS_MAX)),
  /** `1`: of the drafts too, for those who manage media (S15.30). */
  drafts: z.literal('1').optional(),
});
export type MediaCoversQuery = z.output<typeof mediaCoversQuerySchema>;

/** `GET /media`: the filters of the album. An empty parameter is the same as none. */
export const mediaQuerySchema = z.preprocess(
  value =>
    Object.fromEntries(
      Object.entries((value ?? {}) as object).filter(([, v]) => v !== ''),
    ),
  z.object({
    /** One photo: a link to it opens it wherever it stands in the album. */
    id: id.optional(),
    gameId: id.optional(),
    /** The number of a game: of one season with `season`, else of any (S15.26). */
    gameNumber: z.coerce.number().int().min(1).optional(),
    /** Photos without a game. */
    noGame: flag.optional(),
    season: z
      .union([
        z.literal('unknown'),
        z.coerce.number().int().min(1990).max(2100),
      ])
      .optional(),
    playerIds: ids.optional(),
    tagIds: ids.optional(),
    /** Every one of the players and tags, or any of them. */
    match: z.enum(['all', 'any']).default('all'),
    kind: z.enum(['photo', 'video']).optional(),
    sort: z.enum(['new', 'old']).default('new'),
    /** Hidden ones and those of drafts too: only for who keeps the photos. */
    all: flag.default(false),
    status: z.enum(['published', 'hidden']).optional(),
    untagged: flag.optional(),
    limit: z.coerce.number().int().min(1).max(MEDIA_PAGE_MAX).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  }),
);
export type MediaQuery = z.output<typeof mediaQuerySchema>;
