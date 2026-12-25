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
  gameHistorySchema,
  gameTodoInputSchema,
  gameTodoPatchSchema,
  gameTodoReplyInputSchema,
  gameSchema,
  gameUpdateInputSchema,
  fanInputSchema,
  mediaBulkSchema,
  mediaFoldersSchema,
  mediaInputSchema,
  mediaSummarySchema,
  serverHistorySchema,
  seasonCloseReasonSchema,
  seasonClosingOverviewSchema,
  seasonClosingSchema,
  serverStatusSchema,
  youtubeInputSchema,
  mediaSchema,
  playerSchema,
  devSignInSchema,
  playerSeasonGamesSchema,
  statsRangeSchema,
  tagInputSchema,
  tagListInputSchema,
  tagMergeSchema,
  tagPageSchema,
  tagPatchSchema,
  tagSchema,
  teamInputSchema,
  teamSchema,
  accessRequestSchema,
  accessRequestApproveInputSchema,
  accessRequestInputSchema,
  adminUserSchema,
  fanOptionSchema,
  gameDuelAnswerSchema,
  invitationSchema,
  invitationInputSchema,
  invitationListSchema,
  invitationPreviewSchema,
  linkPlayerInputSchema,
  missingGamesSchema,
  featureAudienceInputSchema,
  featureAudienceSchema,
  featuresSchema,
  myPermissionsSchema,
  notificationCountsSchema,
  notificationPageSchema,
  notificationReadAllSchema,
  permissionSchema,
  permissionInputSchema,
  playerClaimSchema,
  playerClaimDecisionSchema,
  playerClaimInputSchema,
  playerClaimRejectSchema,
  profileSchema,
  profileInputSchema,
  registrationInputSchema,
  registrationStatusSchema,
  storyAuthorOptionSchema,
  topFanSchema,
  tournamentEntrantsSchema,
  accountStateInputSchema,
  userBlockInputSchema,
  userInviteInputSchema,
  userRolesInputSchema,
  adminUserUpdateInputSchema,
} from './schemas.js';

/** What the API answers on a failure (`Result` with `ok: false`). */
export const errorResponseSchema = z.object({
  ok: z.literal(false),
  error: apiErrorSchema,
});

/** The person of the session: `GET /auth/whoami`, and `user` of `POST /auth/refresh`. */
const sessionUserSchema = z.object({
  id: z.string(),
  email: z.nullable(z.string()),
  name: z.optional(z.string()),
  surname: z.optional(z.string()),
  avatar: z.optional(z.string()),
  roles: z.array(z.string()),
  identities: z.array(
    z.object({
      provider: z.string(),
      email: z.nullable(z.string()),
      name: z.nullable(z.string()),
      picture: z.nullable(z.string()),
      lastSignInAt: z.nullable(z.string()),
    }),
  ),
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
  PlayerSeasonGames: { schema: playerSeasonGamesSchema, io: 'output' },
  GameInput: { schema: gameInputSchema, io: 'input' },
  GameRevoke: { schema: gameRevokeSchema, io: 'input' },
  GameHistory: { schema: gameHistorySchema, io: 'output' },
  GameTodoInput: { schema: gameTodoInputSchema, io: 'input' },
  GameTodoReplyInput: { schema: gameTodoReplyInputSchema, io: 'input' },
  GameTodoPatch: { schema: gameTodoPatchSchema, io: 'input' },
  GameUpdateInput: { schema: gameUpdateInputSchema, io: 'input' },
  FanInput: { schema: fanInputSchema, io: 'input' },
  TeamInput: { schema: teamInputSchema, io: 'input' },
  DevSignInInput: { schema: devSignInSchema, io: 'input' },
  AccessRequest: { schema: accessRequestSchema, io: 'output' },
  AccessRequestApproveInput: {
    schema: accessRequestApproveInputSchema,
    io: 'input',
  },
  AccessRequestInput: { schema: accessRequestInputSchema, io: 'input' },
  AdminUser: { schema: adminUserSchema, io: 'output' },
  Features: { schema: featuresSchema, io: 'output' },
  FeatureAudience: { schema: featureAudienceSchema, io: 'output' },
  FeatureAudienceInput: { schema: featureAudienceInputSchema, io: 'input' },
  FanOption: { schema: fanOptionSchema, io: 'output' },
  GameDuelAnswer: { schema: gameDuelAnswerSchema, io: 'output' },
  Invitation: { schema: invitationSchema, io: 'output' },
  InvitationInput: { schema: invitationInputSchema, io: 'input' },
  InvitationList: { schema: invitationListSchema, io: 'output' },
  InvitationPreview: { schema: invitationPreviewSchema, io: 'output' },
  LinkPlayerInput: { schema: linkPlayerInputSchema, io: 'input' },
  MissingGames: { schema: missingGamesSchema, io: 'output' },
  MyPermissions: { schema: myPermissionsSchema, io: 'output' },
  NotificationCounts: { schema: notificationCountsSchema, io: 'output' },
  NotificationPage: { schema: notificationPageSchema, io: 'output' },
  NotificationReadAll: { schema: notificationReadAllSchema, io: 'input' },
  Permission: { schema: permissionSchema, io: 'output' },
  PermissionInput: { schema: permissionInputSchema, io: 'input' },
  PlayerClaim: { schema: playerClaimSchema, io: 'output' },
  PlayerClaimDecision: { schema: playerClaimDecisionSchema, io: 'output' },
  PlayerClaimInput: { schema: playerClaimInputSchema, io: 'input' },
  PlayerClaimReject: { schema: playerClaimRejectSchema, io: 'input' },
  Profile: { schema: profileSchema, io: 'output' },
  ProfileInput: { schema: profileInputSchema, io: 'input' },
  RegistrationInput: { schema: registrationInputSchema, io: 'input' },
  RegistrationStatus: { schema: registrationStatusSchema, io: 'output' },
  StoryAuthorOption: { schema: storyAuthorOptionSchema, io: 'output' },
  TopFan: { schema: topFanSchema, io: 'output' },
  TournamentEntrants: { schema: tournamentEntrantsSchema, io: 'output' },
  AccountStateInput: { schema: accountStateInputSchema, io: 'input' },
  UserBlockInput: { schema: userBlockInputSchema, io: 'input' },
  UserInviteInput: { schema: userInviteInputSchema, io: 'input' },
  UserRolesInput: { schema: userRolesInputSchema, io: 'input' },
  UserUpdateInput: { schema: adminUserUpdateInputSchema, io: 'input' },
  SeasonCloseReason: { schema: seasonCloseReasonSchema, io: 'input' },
  SeasonClosing: { schema: seasonClosingSchema, io: 'output' },
  SeasonClosingOverview: {
    schema: seasonClosingOverviewSchema,
    io: 'output',
  },
  SessionUser: { schema: sessionUserSchema, io: 'output' },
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
