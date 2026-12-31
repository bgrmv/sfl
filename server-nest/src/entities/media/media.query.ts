import {
  MEDIA_ALBUMS_MAX,
  MEDIA_COVERS_MAX,
  MEDIA_PAGE_MAX,
} from '@sfl/schemas';
import { z } from 'zod';

const id = z.string().regex(/^[0-9a-f]{24}$/i, 'Not an id');
const ids = z
  .string()
  .transform(text => text.split(',').filter(Boolean))
  .pipe(z.array(id).max(40));
const flag = z.enum(['true', 'false']).transform(value => value === 'true');

/** `2026-07-12`: a day that exists. */
const day = z.iso.date();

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

/** An empty parameter is the same as none. */
const withoutEmpty = (value: unknown) =>
  Object.fromEntries(
    Object.entries((value ?? {}) as object).filter(([, v]) => v !== ''),
  );

/** What the album and the albums are filtered by. */
const filters = z.object({
  gameId: id.optional(),
  /** The number of a game: of one season with `season`, else of any (S15.26). */
  gameNumber: z.coerce.number().int().min(1).optional(),
  /** Photos without a game; `false`: only those of games. */
  noGame: flag.optional(),
  season: z
    .union([z.literal('unknown'), z.coerce.number().int().min(1990).max(2100)])
    .optional(),
  playerIds: ids.optional(),
  tagIds: ids.optional(),
  /** Every one of the players and tags, or any of them. */
  match: z.enum(['all', 'any']).default('all'),
  kind: z.enum(['photo', 'video']).optional(),
  status: z.enum(['published', 'hidden']).optional(),
  untagged: flag.optional(),
  /** The day of the game, without a game the day the photo was taken; both ends count (S15.32). */
  from: day.optional(),
  to: day.optional(),
  /** The day it was taken is not known. */
  undated: flag.optional(),
});
export type MediaFilters = z.output<typeof filters>;

/** `GET /media`: the filters of the album. */
export const mediaQuerySchema = z.preprocess(
  withoutEmpty,
  filters.extend({
    /** One photo: a link to it opens it wherever it stands in the album. */
    id: id.optional(),
    sort: z.enum(['new', 'old']).default('new'),
    /** Hidden ones and those of drafts too: only for who keeps the photos. */
    all: flag.default(false),
    limit: z.coerce.number().int().min(1).max(MEDIA_PAGE_MAX).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  }),
);
export type MediaQuery = z.output<typeof mediaQuerySchema>;

/** `GET /media/albums`: the same files by games and days (S15.32). */
export const mediaAlbumsQuerySchema = z.preprocess(
  withoutEmpty,
  filters.extend({
    /** `added`: where files were added last. */
    sort: z.enum(['new', 'old', 'added']).default('new'),
    limit: z.coerce.number().int().min(1).max(MEDIA_ALBUMS_MAX).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  }),
);
export type MediaAlbumsQuery = z.output<typeof mediaAlbumsQuerySchema>;
