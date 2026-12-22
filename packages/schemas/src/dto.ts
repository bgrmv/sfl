// Types of the API: taken from the schemas, never written by hand twice.
import type * as z from 'zod/mini';

import type {
  COMMENT_FLAGS,
  COMMENT_STAGES,
  commentInQueueSchema,
  commentInputSchema,
  statsRangeQuerySchema,
  statsRangeSchema,
  commentShape,
  commentModerationSchema,
  mediaInputSchema,
  mediaShape,
  gameInputSchema,
  gameShape,
  gameUpdateInputSchema,
  playerShape,
  playerStatisticSchema,
  playerUserShape,
  devSignInSchema,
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

export type CommentDTO = z.infer<typeof commentShape>;
export type CommentInput = z.input<typeof commentInputSchema>;
export type CommentModeration = z.input<typeof commentModerationSchema>;

export type StatsRangeQuery = z.infer<typeof statsRangeQuerySchema>;
export type StatsRangeDTO = z.infer<typeof statsRangeSchema>;
export type CommentInQueueDTO = z.infer<typeof commentInQueueSchema>;
export type CommentFlag = (typeof COMMENT_FLAGS)[number];
export type CommentStage = (typeof COMMENT_STAGES)[number];
