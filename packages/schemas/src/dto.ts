// Types of the API: taken from the schemas, never written by hand twice.
import type * as z from 'zod/mini';

import type {
  COMMENT_FLAGS,
  COMMENT_STAGES,
  commentInQueueSchema,
  commentInputSchema,
  captainResultsSchema,
  meetingGameSchema,
  playerPairSchema,
  playerProfileQuerySchema,
  playerProfileSchema,
  playerRecordSchema,
  playersCompareQuerySchema,
  playersCompareSchema,
  seasonDraftsSchema,
  playerSeasonGamesQuerySchema,
  playerSeasonGamesSchema,
  playerStyleAxisSchema,
  statsRangeQuerySchema,
  statsRangeSchema,
  systemComparisonSchema,
  commentShape,
  commentModerationSchema,
  mediaAlbumSchema,
  mediaAlbumsSchema,
  mediaBulkSchema,
  mediaCoversSchema,
  mediaFoldersSchema,
  mediaInputSchema,
  mediaOrderSchema,
  mediaPatchSchema,
  mediaSummarySchema,
  SERVER_RANGES,
  serverHistorySchema,
  serverStatusSchema,
  VISIT_RANGES,
  visitInputSchema,
  visitsReportSchema,
  youtubeInputSchema,
  mediaShape,
  gameInputSchema,
  gameShape,
  gameUpdateInputSchema,
  playerShape,
  playerStatisticSchema,
  playerUserShape,
  devSignInSchema,
  tagInputSchema,
  tagListInputSchema,
  tagMergeSchema,
  tagPageSchema,
  tagPatchSchema,
  tagShape,
  teamInGameInputSchema,
  teamInputSchema,
  teamShape,
} from './schemas.js';

/** A team of a game as it travels over the API. */
export type TeamDTO = z.infer<typeof teamShape>;
/** What one player did in one game (a dual player has a row per team). */
export type PlayerStatisticDTO = z.infer<typeof playerStatisticSchema>;
/** The person behind a player; `id`, `surname` for an ADMIN only (S8.10). */
export type PlayerUserDTO = z.infer<typeof playerUserShape>;
/** A player as it travels over the API. */
export type PlayerDTO = z.infer<typeof playerShape>;
/** A game as it travels over the API: dates are ISO strings. */
export type GameDTO = z.infer<typeof gameShape>;

/** What the client sends to create a team. */
export type TeamInput = z.input<typeof teamInputSchema>;
export type TeamInGameInput = z.input<typeof teamInGameInputSchema>;
/** What the client sends to create or replace a game (before validation). */
export type GameInput = z.input<typeof gameInputSchema>;
/** The same after validation: `playedAt` is a Date. */
export type GameInputParsed = z.output<typeof gameInputSchema>;
export type GameUpdateInput = z.input<typeof gameUpdateInputSchema>;
export type DevSignInInput = z.infer<typeof devSignInSchema>;

export type MediaDTO = z.infer<typeof mediaShape>;
export type MediaInput = z.input<typeof mediaInputSchema>;
export type MediaPatch = z.input<typeof mediaPatchSchema>;
/** The preview of a game with the number of its photos and videos (S15.21). */
export type GameCover = Omit<
  z.infer<typeof mediaCoversSchema>[number],
  'cover'
> & { cover: MediaDTO };
export type MediaAlbum = Omit<z.infer<typeof mediaAlbumSchema>, 'items'> & {
  items: MediaDTO[];
};
export type MediaAlbums = Omit<z.infer<typeof mediaAlbumsSchema>, 'albums'> & {
  albums: MediaAlbum[];
};
export type MediaBulkInput = z.input<typeof mediaBulkSchema>;
export type MediaOrderInput = z.input<typeof mediaOrderSchema>;
export type YoutubeInput = z.input<typeof youtubeInputSchema>;
export type MediaFolders = z.infer<typeof mediaFoldersSchema>;
export type MediaSummary = z.infer<typeof mediaSummarySchema>;
export type ServerStatus = z.infer<typeof serverStatusSchema>;
export type ServerHistory = z.infer<typeof serverHistorySchema>;
export type VisitInput = z.infer<typeof visitInputSchema>;
export type VisitsReport = z.infer<typeof visitsReportSchema>;
export type VisitRange = (typeof VISIT_RANGES)[number];

export type TagDTO = z.infer<typeof tagShape>;
export type TagPageDTO = z.infer<typeof tagPageSchema>;
export type TagInput = z.input<typeof tagInputSchema>;
export type TagPatch = z.input<typeof tagPatchSchema>;
export type TagListInput = z.input<typeof tagListInputSchema>;
export type TagMerge = z.input<typeof tagMergeSchema>;

export type CommentDTO = z.infer<typeof commentShape>;
export type CommentInput = z.input<typeof commentInputSchema>;
export type CommentModeration = z.input<typeof commentModerationSchema>;

export type StatsRangeQuery = z.infer<typeof statsRangeQuerySchema>;
export type StatsRangeDTO = z.infer<typeof statsRangeSchema>;
export type PlayerSeasonGamesQuery = z.infer<
  typeof playerSeasonGamesQuerySchema
>;
export type PlayerSeasonGamesDTO = z.infer<typeof playerSeasonGamesSchema>;

export type PlayerProfileQuery = z.infer<typeof playerProfileQuerySchema>;
export type PlayerRecord = z.infer<typeof playerRecordSchema>;
export type PlayerPair = z.infer<typeof playerPairSchema>;
export type PlayerStyleAxis = z.infer<typeof playerStyleAxisSchema>;
export type PlayerProfileDTO = z.infer<typeof playerProfileSchema>;

export type PlayersCompareQuery = z.infer<typeof playersCompareQuerySchema>;
export type MeetingGame = z.infer<typeof meetingGameSchema>;
export type CaptainResults = z.infer<typeof captainResultsSchema>;
export type SystemComparison = z.infer<typeof systemComparisonSchema>;
export type PlayersCompareDTO = z.infer<typeof playersCompareSchema>;
export type SeasonDrafts = z.infer<typeof seasonDraftsSchema>;
export type CommentInQueueDTO = z.infer<typeof commentInQueueSchema>;
export type CommentFlag = (typeof COMMENT_FLAGS)[number];
export type CommentStage = (typeof COMMENT_STAGES)[number];
export type ServerRange = (typeof SERVER_RANGES)[number];
