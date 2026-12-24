// The description of the API for OpenAPI 3.0, made from the same zod schemas that
// the client and the server validate with (S3.19, ADR 0018): the schema is the
// source, the document is derived and never written by hand.
import * as z from 'zod/mini';

import { apiErrorSchema } from './api-response.js';
import {
  commentInQueueSchema,
  commentInputSchema,
  commentModerationSchema,
  commentSchema,
  gameInputSchema,
  gameRevokeSchema,
  gameTodoInputSchema,
  gameTodoPatchSchema,
  gameSchema,
  gameUpdateInputSchema,
  fanInputSchema,
  mediaBulkSchema,
  mediaFoldersSchema,
  mediaInputSchema,
  mediaSummarySchema,
  serverHistorySchema,
  serverStatusSchema,
  youtubeInputSchema,
  mediaSchema,
  playerSchema,
  devSignInSchema,
  statsRangeSchema,
  tagInputSchema,
  tagListInputSchema,
  tagMergeSchema,
  tagPageSchema,
  tagPatchSchema,
  tagSchema,
  teamInputSchema,
  teamSchema,
} from './schemas.js';

/** What the API answers on a failure (`Result` with `ok: false`). */
export const errorResponseSchema = z.object({
  ok: z.literal(false),
  error: apiErrorSchema,
});

/** Name in `components.schemas` → schema and the side it describes. */
const COMPONENTS = {
  Player: { schema: playerSchema, io: 'output' },
  Game: { schema: gameSchema, io: 'output' },
  Comment: { schema: commentSchema, io: 'output' },
  CommentInQueue: { schema: commentInQueueSchema, io: 'output' },
  CommentInput: { schema: commentInputSchema, io: 'input' },
  CommentModeration: { schema: commentModerationSchema, io: 'input' },
  Media: { schema: mediaSchema, io: 'output' },
  MediaInput: { schema: mediaInputSchema, io: 'input' },
  MediaBulk: { schema: mediaBulkSchema, io: 'input' },
  MediaFolders: { schema: mediaFoldersSchema, io: 'output' },
  MediaSummary: { schema: mediaSummarySchema, io: 'output' },
  ServerStatus: { schema: serverStatusSchema, io: 'output' },
  ServerHistory: { schema: serverHistorySchema, io: 'output' },
  YoutubeInput: { schema: youtubeInputSchema, io: 'input' },
  Tag: { schema: tagSchema, io: 'output' },
  TagPage: { schema: tagPageSchema, io: 'output' },
  TagInput: { schema: tagInputSchema, io: 'input' },
  TagPatch: { schema: tagPatchSchema, io: 'input' },
  TagListInput: { schema: tagListInputSchema, io: 'input' },
  TagMerge: { schema: tagMergeSchema, io: 'input' },
  Team: { schema: teamSchema, io: 'output' },
  StatsRange: { schema: statsRangeSchema, io: 'output' },
  GameInput: { schema: gameInputSchema, io: 'input' },
  GameRevoke: { schema: gameRevokeSchema, io: 'input' },
  GameTodoInput: { schema: gameTodoInputSchema, io: 'input' },
  GameTodoPatch: { schema: gameTodoPatchSchema, io: 'input' },
  GameUpdateInput: { schema: gameUpdateInputSchema, io: 'input' },
  FanInput: { schema: fanInputSchema, io: 'input' },
  TeamInput: { schema: teamInputSchema, io: 'input' },
  DevSignInInput: { schema: devSignInSchema, io: 'input' },
  ApiError: { schema: apiErrorSchema, io: 'output' },
  ErrorResponse: { schema: errorResponseSchema, io: 'output' },
} as const;

export type OpenApiComponentName = keyof typeof COMPONENTS;

/** `components.schemas` of the document, JSON Schema in the OpenAPI 3.0 dialect. */
export function openApiSchemas(): Record<OpenApiComponentName, object> {
  const out = {} as Record<OpenApiComponentName, object>;
  for (const [name, { schema, io }] of Object.entries(COMPONENTS)) {
    out[name as OpenApiComponentName] = z.toJSONSchema(schema, {
      target: 'openapi-3.0',
      io,
      // The date is a string on the wire; no transform can be described
      unrepresentable: 'any',
    });
  }
  return out;
}

/** A `$ref` to a component, for `@ApiBody({ schema })` and responses. */
export function openApiRef(name: OpenApiComponentName): { $ref: string } {
  return { $ref: `#/components/schemas/${name}` };
}
