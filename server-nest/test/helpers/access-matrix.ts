// The access matrix (S2.4): every closed route with the roles let in. A new route
// must be added to CLOSED, otherwise the completeness test of access.test.ts fails.
// The checks are split over three files so that the workers run them at once (S2.9).
import { SEASON_CLOSE_TASK_KEYS } from '@sfl/schemas';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Types } from 'mongoose';
import { afterAll, beforeAll, vi } from 'vitest';

import { writeManifest } from '../../src/entities/backups/backup-files';
import {
  createTestApp,
  EDITOR_EMAIL,
  MODERATOR_EMAIL,
  TestApp,
} from './test-app';
import { mp4 } from './mp4';
import { movingPicture } from './pictures';
import { markDeleted } from './deleted-game';
import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  moderator,
  postGame,
} from './fixtures';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface Target {
  gameId: string;
  /** A closed item of the to-do list of the game (S10.99): the confirmation still goes. */
  /** A closed item of the to-do list, the moderator's. */
  todoId: string;
  /** A draft with an open item: it would stop the confirmation of the game of the matrix. */
  asked: { gameId: string; todoId: string };
  mediaId: string;
  /** A video without a moving preview, and the preview for it. */
  stillVideoId: string;
  moving: Buffer;
  /** The only photo of the game: an order needs it (S15.24). */
  gameMediaId: string;
  /** A tag nobody uses, and another to merge it into (S14.2). */
  tagId: string;
  otherTagId: string;
  commentId: string;
  playerId: string;
  /** A player without games: the only kind that can be deleted. */
  freePlayerId: string;
  userId: string;
  /** A live invitation link of the player `playerId`. */
  invitationId: string;
  /** A request for access in the queue (S8.26). */
  accessRequestId: string;
  /** A registered person without a player, and the claim on `freePlayerId` (S10.91). */
  claimantId: string;
  claimId: string;
  /** A pending claim of the editor: only its owner cancels it. */
  editorClaimId: string;
  /** A notification of the editor (S10.159). */
  notificationId: string;
  playerIds: [string, string];
  /** A season that is over with every task of its closing settled, and a closed one (S10.140). */
  openSeason: number;
  closedSeason: number;
}

export interface Case {
  name: string;
  method: Method;
  path: (t: Target) => string;
  body?: (t: Target) => object;
  /** A photo goes as multipart: the file and the fields. */
  upload?: boolean;
  /** Sends an MP4 as `file` (S15.20). */
  video?: boolean;
  motion?: boolean;
  /** Any signed-in user may call it; otherwise only ADMIN. */
  anyRole?: boolean;
  /** The lowest role let in (docs/access-matrix.md, ADR 0030); ADMIN when not given. */
  min?: 'MODERATOR' | 'EDITOR';
  /** The target game is published (a revoke needs one); otherwise it is a draft confirmed by the moderator. */
  published?: boolean;
  /**
   * The success is checked as this role: the moderator made the confirmation the
   * case takes back; the editor leaves the own account (an ADMIN may not).
   */
  as?: 'moderator' | 'editor';
  /** The target game is deleted (a restore needs one). */
  deleted?: boolean;
  /** What a plain USER gets where any role is let in but the record is not his. */
  userStatus?: number;
}

// Every route that changes data, plus the protected reads. A new route must be
// added here, otherwise the completeness test below fails.
export const CLOSED: Case[] = [
  {
    name: 'GET /auth/invitations',
    min: 'EDITOR',
    method: 'get',
    path: () => '/auth/invitations',
  },
  {
    name: 'GET /users',
    min: 'MODERATOR',
    method: 'get',
    path: () => '/users',
  },
  {
    name: 'POST /users',
    min: 'EDITOR',
    method: 'post',
    path: () => '/users',
    body: () => ({
      name: 'Matrix',
      surname: '',
      email: `matrix-${new Types.ObjectId().toHexString()}@sfl.test`,
      role: 'USER',
    }),
  },
  {
    name: 'GET /users/story-authors',
    min: 'EDITOR',
    method: 'get',
    path: () => '/users/story-authors',
  },
  {
    name: 'GET /users/fan-options',
    min: 'EDITOR',
    method: 'get',
    path: () => '/users/fan-options',
  },
  {
    name: 'POST /users/fans',
    min: 'EDITOR',
    method: 'post',
    path: () => '/users/fans',
    // A new person every call: the same name twice is a conflict
    body: () => ({
      name: 'Matrix',
      surname: new Types.ObjectId().toHexString(),
    }),
  },
  {
    name: 'GET /users/:id',
    min: 'MODERATOR',
    method: 'get',
    path: t => `/users/${t.userId}`,
  },
  {
    name: 'PATCH /users/:id',
    min: 'EDITOR',
    method: 'patch',
    path: t => `/users/${t.userId}`,
    body: () => ({ name: 'Matrix', surname: '', nickname: null, email: null }),
  },
  {
    name: 'GET /access-requests',
    min: 'EDITOR',
    method: 'get',
    path: () => '/access-requests',
  },
  {
    name: 'POST /access-requests/:id/approve',
    min: 'EDITOR',
    method: 'post',
    path: t => `/access-requests/${t.accessRequestId}/approve`,
    body: () => ({ role: 'USER' }),
  },
  {
    name: 'POST /access-requests/:id/reject',
    min: 'EDITOR',
    method: 'post',
    path: t => `/access-requests/${t.accessRequestId}/reject`,
  },
  {
    name: 'PATCH /users/:id/roles',
    min: 'MODERATOR',
    method: 'patch',
    path: t => `/users/${t.userId}/roles`,
    body: () => ({ role: 'USER' }),
  },
  {
    name: 'POST /auth/invitations',
    min: 'EDITOR',
    method: 'post',
    path: () => '/auth/invitations',
    body: t => ({ playerId: t.playerId }),
  },
  {
    name: 'DELETE /auth/invitations/:id',
    min: 'EDITOR',
    method: 'delete',
    path: t => `/auth/invitations/${t.invitationId}`,
  },
  {
    name: 'POST /games',
    min: 'EDITOR',
    method: 'post',
    path: () => '/games',
    body: t => gameBody(t.playerIds, { number: 40, status: 'draft' }),
  },
  {
    name: 'PATCH /games/:id',
    min: 'EDITOR',
    method: 'patch',
    path: t => `/games/${t.gameId}`,
    body: t => ({
      ...gameBody(t.playerIds, { number: 41, status: 'draft' }),
      id: t.gameId,
    }),
  },
  {
    name: 'PUT /games/:id',
    min: 'EDITOR',
    method: 'put',
    path: t => `/games/${t.gameId}`,
    body: t => gameBody(t.playerIds, { number: 42, status: 'draft' }),
  },
  {
    name: 'POST /games/:id/lock',
    min: 'EDITOR',
    method: 'post',
    path: t => `/games/${t.gameId}/lock`,
  },
  {
    name: 'DELETE /games/:id/lock',
    min: 'EDITOR',
    method: 'delete',
    path: t => `/games/${t.gameId}/lock`,
  },
  {
    name: 'GET /games/:id/history',
    min: 'MODERATOR',
    method: 'get',
    path: t => `/games/${t.gameId}/history`,
  },
  {
    name: 'POST /games/:id/todos',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/games/${t.gameId}/todos`,
    body: () => ({ text: 'The matrix asks' }),
  },
  {
    name: 'POST /games/:id/todos/:todoId/replies',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/games/${t.asked.gameId}/todos/${t.asked.todoId}/replies`,
    body: () => ({ text: 'The matrix answers' }),
  },
  {
    // The item is the moderator's: only its author closes it (S10.157)
    name: 'PATCH /games/:id/todos/:todoId',
    min: 'MODERATOR',
    method: 'patch',
    path: t => `/games/${t.gameId}/todos/${t.todoId}`,
    body: () => ({ done: true, reason: 'The matrix closes it' }),
    as: 'moderator',
  },
  {
    name: 'POST /games/:id/confirm',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/games/${t.gameId}/confirm`,
    as: undefined,
  },
  {
    name: 'DELETE /games/:id/confirm',
    min: 'MODERATOR',
    method: 'delete',
    path: t => `/games/${t.gameId}/confirm`,
    as: 'moderator',
  },
  {
    name: 'PATCH /games/:id/additions',
    min: 'EDITOR',
    method: 'patch',
    path: t => `/games/${t.gameId}/additions`,
    body: () => ({ description: 'The matrix checks the story' }),
    published: true,
  },
  {
    name: 'POST /games/:id/revoke',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/games/${t.gameId}/revoke`,
    body: () => ({ reason: 'The matrix checks the revoke' }),
    published: true,
  },
  {
    name: 'GET /games/missing',
    min: 'EDITOR',
    method: 'get',
    path: () => '/games/missing',
  },
  {
    name: 'GET /games/queue',
    min: 'EDITOR',
    method: 'get',
    path: () => '/games/queue',
  },
  {
    name: 'GET /games/queue/weeks',
    min: 'EDITOR',
    method: 'get',
    path: () => '/games/queue/weeks',
  },
  {
    name: 'GET /games/deleted',
    min: 'EDITOR',
    method: 'get',
    path: () => '/games/deleted',
  },
  {
    name: 'POST /games/:id/restore',
    min: 'EDITOR',
    method: 'post',
    path: t => `/games/${t.gameId}/restore`,
    deleted: true,
  },
  {
    name: 'POST /players',
    min: 'EDITOR',
    method: 'post',
    path: () => '/players',
    body: () => ({
      players: [
        {
          nickname: 'Matrix',
          number: 77,
          user: { email: 'matrix@sfl.test', name: 'Test', surname: 'Person' },
        },
      ],
    }),
  },
  {
    name: 'PATCH /players/:id',
    min: 'EDITOR',
    method: 'patch',
    path: t => `/players/${t.playerId}`,
    // The nickname of a person is unique (S10.155): one per player
    body: t => ({ nickname: `Matrix-${t.playerId}`, user: { id: t.userId } }),
  },
  {
    name: 'PUT /players/:id/tournament/:season',
    min: 'MODERATOR',
    method: 'put',
    path: t => `/players/${t.playerId}/tournament/2027`,
  },
  {
    name: 'DELETE /players/:id/tournament/:season',
    min: 'MODERATOR',
    method: 'delete',
    path: t => `/players/${t.playerId}/tournament/2027`,
  },
  {
    name: 'DELETE /players/:id',
    method: 'delete',
    path: t => `/players/${t.freePlayerId}`,
  },
  {
    name: 'POST /players/:id/anonymize',
    method: 'post',
    path: t => `/players/${t.freePlayerId}/anonymize`,
  },
  {
    name: 'POST /players/recalculations',
    method: 'post',
    path: () => '/players/recalculations',
    body: t => ({ seasonId: 2024, playerIds: [t.playerId] }),
  },
  {
    name: 'POST /players/recalculations/full',
    method: 'post',
    path: () => '/players/recalculations/full',
    body: () => ({ seasonId: 2024, apply: false }),
  },
  {
    name: 'POST /teams',
    min: 'EDITOR',
    method: 'post',
    path: () => '/teams',
    body: () => ({
      name: 'Matrix team',
      color: 'RED',
      description: null,
      logo: null,
    }),
  },
  {
    name: 'POST /roles',
    method: 'post',
    path: () => '/roles',
    body: () => ({ name: 'TEST' }),
  },
  {
    name: 'POST /migrations/recalculate-games',
    method: 'post',
    path: () => '/migrations/recalculate-games',
    body: () => ({ apply: false }),
  },
  {
    name: 'GET /migrations/status',
    method: 'get',
    path: () => '/migrations/status',
  },
  {
    name: 'POST /migrations/migrate-positions',
    method: 'post',
    path: () => '/migrations/migrate-positions',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/positions-sea-dune',
    method: 'post',
    path: () => '/migrations/positions-sea-dune',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/split-positions-by-half',
    method: 'post',
    path: () => '/migrations/split-positions-by-half',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/game-review-status',
    method: 'post',
    path: () => '/migrations/game-review-status',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/set-game-author',
    method: 'post',
    path: () => '/migrations/set-game-author',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/move-round-review',
    method: 'post',
    path: () => '/migrations/move-round-review',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/team-colors',
    method: 'post',
    path: () => '/migrations/team-colors',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/drop-player-captain-flag',
    method: 'post',
    path: () => '/migrations/drop-player-captain-flag',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/media-copies',
    method: 'post',
    path: () => '/migrations/media-copies',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/copy-nickname-to-user',
    method: 'post',
    path: () => '/migrations/copy-nickname-to-user',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/show-birthdays',
    method: 'post',
    path: () => '/migrations/show-birthdays',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/forecast-backfill',
    method: 'post',
    path: () => '/migrations/forecast-backfill',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/recalculate-forecasts',
    method: 'post',
    path: () => '/migrations/recalculate-forecasts',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/rename-football-terms',
    method: 'post',
    path: () => '/migrations/rename-football-terms',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/ensure-roles',
    method: 'post',
    path: () => '/migrations/ensure-roles',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/ensure-permissions',
    method: 'post',
    path: () => '/migrations/ensure-permissions',
    body: () => ({ apply: false }),
  },
  {
    name: 'GET /permissions',
    method: 'get',
    path: () => '/permissions',
  },
  {
    name: 'PATCH /permissions/:key',
    method: 'patch',
    path: () => '/permissions/teams.edit',
    body: () => ({ min: 'EDITOR' }),
  },
  {
    name: 'GET /features/audiences',
    method: 'get',
    path: () => '/features/audiences',
  },
  {
    name: 'PATCH /features/:key',
    method: 'patch',
    path: () => '/features/FF_PUBLIC_PAGE_TAGS',
    body: () => ({ enabled: false }),
  },
  {
    name: 'POST /migrations/keep-highest-role',
    method: 'post',
    path: () => '/migrations/keep-highest-role',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/promote-moderators-to-editor',
    method: 'post',
    path: () => '/migrations/promote-moderators-to-editor',
    body: () => ({ apply: false }),
  },
  {
    name: 'POST /migrations/drop-passwords-and-emails',
    method: 'post',
    path: () => '/migrations/drop-passwords-and-emails',
    body: () => ({ apply: false }),
  },
  {
    name: 'DELETE /users/:id/google',
    method: 'delete',
    path: t => `/users/${t.userId}/google`,
  },
  {
    name: 'POST /users/:id/block',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/users/${t.userId}/block`,
    body: () => ({ reason: 'access matrix' }),
  },
  {
    name: 'POST /users/:id/unblock',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/users/${t.userId}/unblock`,
  },
  {
    name: 'PUT /users/:id/state',
    method: 'put',
    path: t => `/users/${t.userId}/state`,
    body: () => ({ state: 'active' }),
  },
  {
    name: 'POST /media',
    min: 'MODERATOR',
    method: 'post',
    path: () => '/media',
    upload: true,
  },
  {
    name: 'POST /media/video',
    min: 'MODERATOR',
    method: 'post',
    path: () => '/media/video',
    video: true,
  },
  {
    name: 'POST /media/:id/motion',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/media/${t.stillVideoId}/motion`,
    motion: true,
  },
  // `useMatrix` answers instead of YouTube and Google
  {
    name: 'POST /media/youtube',
    min: 'MODERATOR',
    method: 'post',
    path: () => '/media/youtube',
    body: () => ({ url: 'https://youtu.be/dQw4w9WgXcQ' }),
  },
  {
    name: 'GET /media/summary',
    min: 'MODERATOR',
    method: 'get',
    path: () => '/media/summary',
  },
  {
    name: 'GET /media/albums',
    min: 'MODERATOR',
    method: 'get',
    path: () => '/media/albums',
  },
  {
    name: 'POST /media/check',
    method: 'post',
    path: () => '/media/check',
    body: () => ({ apply: false }),
  },
  {
    name: 'PATCH /media/bulk',
    min: 'MODERATOR',
    method: 'patch',
    path: () => '/media/bulk',
    body: t => ({ ids: [t.mediaId], season: 2026 }),
  },
  {
    name: 'PUT /media/order',
    min: 'MODERATOR',
    method: 'put',
    path: () => '/media/order',
    body: t => ({
      gameId: t.gameId,
      was: [t.gameMediaId],
      ids: [t.gameMediaId],
    }),
  },
  {
    name: 'POST /players/:id/photo',
    min: 'EDITOR',
    method: 'post',
    path: t => `/players/${t.playerId}/photo`,
    upload: true,
  },
  {
    name: 'DELETE /players/:id/photo',
    min: 'EDITOR',
    method: 'delete',
    path: t => `/players/${t.playerId}/photo`,
  },
  {
    name: 'POST /me/avatar',
    anyRole: true,
    method: 'post',
    path: () => '/me/avatar',
    upload: true,
  },
  {
    name: 'POST /me/avatar/google',
    anyRole: true,
    method: 'post',
    path: () => '/me/avatar/google',
  },
  {
    name: 'DELETE /me/avatar',
    anyRole: true,
    method: 'delete',
    path: () => '/me/avatar',
  },
  { name: 'GET /audit', method: 'get', path: () => '/audit' },
  { name: 'GET /backups', method: 'get', path: () => '/backups' },
  { name: 'POST /backups', method: 'post', path: () => '/backups' },
  {
    name: 'GET /backups/:name/file',
    method: 'get',
    path: () => `/backups/${seededDump()}/file`,
  },
  {
    name: 'GET /server/status',
    method: 'get',
    path: () => '/server/status',
  },
  {
    name: 'GET /visits',
    method: 'get',
    path: () => '/visits',
  },
  {
    name: 'GET /server/history',
    method: 'get',
    path: () => '/server/history',
  },
  {
    name: 'GET /comments/queue',
    min: 'MODERATOR',
    method: 'get',
    path: () => '/comments/queue',
  },
  {
    name: 'PATCH /comments/:id',
    min: 'MODERATOR',
    method: 'patch',
    path: t => `/comments/${t.commentId}`,
    body: () => ({ status: 'approved' }),
  },
  {
    name: 'DELETE /comments/:id',
    min: 'MODERATOR',
    method: 'delete',
    path: t => `/comments/${t.commentId}`,
  },
  {
    name: 'GET /media/:id/original',
    min: 'MODERATOR',
    method: 'get',
    path: t => `/media/${t.mediaId}/original`,
  },
  {
    name: 'PATCH /media/:id',
    min: 'MODERATOR',
    method: 'patch',
    path: t => `/media/${t.mediaId}`,
    body: () => ({ caption: 'Changed' }),
  },
  {
    name: 'DELETE /media/:id',
    min: 'MODERATOR',
    method: 'delete',
    path: t => `/media/${t.mediaId}`,
  },
  {
    name: 'POST /tags',
    min: 'MODERATOR',
    method: 'post',
    path: () => '/tags',
    body: () => ({ label: `matrix${new Types.ObjectId().toHexString()}` }),
  },
  {
    name: 'PATCH /tags/:id',
    min: 'MODERATOR',
    method: 'patch',
    path: t => `/tags/${t.tagId}`,
    body: () => ({ description: 'Changed by the matrix' }),
  },
  {
    name: 'DELETE /tags/:id',
    min: 'MODERATOR',
    method: 'delete',
    path: t => `/tags/${t.tagId}`,
  },
  {
    name: 'POST /tags/:id/merge',
    min: 'MODERATOR',
    method: 'post',
    path: t => `/tags/${t.tagId}/merge`,
    body: t => ({ into: t.otherTagId }),
  },
  {
    name: 'PUT /games/:id/tags',
    min: 'MODERATOR',
    method: 'put',
    path: t => `/games/${t.gameId}/tags`,
    body: () => ({ labels: ['matrixGame'] }),
  },
  {
    name: 'PUT /players/:id/tags',
    min: 'MODERATOR',
    method: 'put',
    path: t => `/players/${t.playerId}/tags`,
    body: () => ({ labels: ['matrixPlayer'] }),
  },
  {
    name: 'PUT /media/:id/tags',
    min: 'MODERATOR',
    method: 'put',
    path: t => `/media/${t.mediaId}/tags`,
    body: () => ({ labels: ['matrixPhoto'] }),
  },
  // The closing of a season (S10.140)
  {
    name: 'GET /seasons/closing',
    min: 'MODERATOR',
    method: 'get',
    path: () => '/seasons/closing',
  },
  {
    name: 'GET /seasons/:season/closing',
    method: 'get',
    path: t => `/seasons/${t.openSeason}/closing`,
  },
  {
    name: 'POST /seasons/:season/closing',
    method: 'post',
    path: t => `/seasons/${t.openSeason}/closing`,
  },
  {
    name: 'POST /seasons/:season/closing/reopen',
    method: 'post',
    path: t => `/seasons/${t.closedSeason}/closing/reopen`,
    body: () => ({ reason: 'The matrix opens it' }),
  },
  {
    name: 'POST /seasons/:season/closing/tasks/:key',
    method: 'post',
    path: t => `/seasons/${t.openSeason}/closing/tasks/forecast`,
  },
  {
    name: 'PUT /seasons/:season/closing/tasks/:key/skip',
    method: 'put',
    path: t => `/seasons/${t.openSeason}/closing/tasks/forecast/skip`,
    body: () => ({ reason: 'The matrix skips it' }),
  },
  {
    name: 'DELETE /seasons/:season/closing/tasks/:key/skip',
    method: 'delete',
    path: t => `/seasons/${t.openSeason}/closing/tasks/forecast/skip`,
  },
  { name: 'GET /me', method: 'get', path: () => '/me', anyRole: true },
  {
    name: 'GET /me/birthday',
    anyRole: true,
    method: 'get',
    path: () => '/me/birthday',
  },
  {
    name: 'PUT /me/birthday',
    anyRole: true,
    method: 'put',
    path: () => '/me/birthday',
    body: () => ({ birthDate: null, visibility: 'hidden' }),
  },
  {
    name: 'PUT /me/surname',
    anyRole: true,
    method: 'put',
    path: () => '/me/surname',
    body: () => ({ hidden: false }),
  },
  {
    name: 'PUT /me/nickname',
    anyRole: true,
    method: 'put',
    path: () => '/me/nickname',
    body: () => ({ hidden: false }),
  },
  // "This is me" (S10.91)
  {
    name: 'POST /claims',
    method: 'post',
    path: () => '/claims',
    body: t => ({ playerId: t.freePlayerId }),
    anyRole: true,
  },
  {
    name: 'GET /claims/mine',
    method: 'get',
    path: () => '/claims/mine',
    anyRole: true,
  },
  {
    name: 'POST /claims/:id/cancel',
    method: 'post',
    path: t => `/claims/${t.editorClaimId}/cancel`,
    anyRole: true,
    as: 'editor',
    userStatus: 404,
  },
  // The own notifications (S10.159); the one of the editor does not exist for others
  {
    name: 'GET /notifications',
    method: 'get',
    path: () => '/notifications',
    anyRole: true,
  },
  {
    name: 'GET /notifications/counts',
    method: 'get',
    path: () => '/notifications/counts',
    anyRole: true,
  },
  {
    name: 'POST /notifications/read',
    method: 'post',
    path: () => '/notifications/read',
    body: () => ({}),
    anyRole: true,
  },
  {
    name: 'POST /notifications/:id/read',
    method: 'post',
    path: t => `/notifications/${t.notificationId}/read`,
    anyRole: true,
    as: 'editor',
    userStatus: 404,
  },
  { name: 'GET /claims', min: 'EDITOR', method: 'get', path: () => '/claims' },
  {
    name: 'POST /claims/:id/approve',
    min: 'EDITOR',
    method: 'post',
    path: t => `/claims/${t.claimId}/approve`,
  },
  {
    name: 'POST /claims/:id/reject',
    min: 'EDITOR',
    method: 'post',
    path: t => `/claims/${t.claimId}/reject`,
    body: () => ({ reason: 'Matrix' }),
  },
  {
    name: 'POST /users/:id/player',
    min: 'EDITOR',
    method: 'post',
    path: t => `/users/${t.claimantId}/player`,
    body: t => ({ playerId: t.freePlayerId }),
  },
  // Leaving anonymizes the caller: it runs last for the plain user and the editor (S8.20)
  {
    name: 'DELETE /me',
    method: 'delete',
    path: () => '/me',
    anyRole: true,
    as: 'editor',
  },
  {
    name: 'PATCH /me',
    method: 'patch',
    path: () => '/me',
    body: () => ({ name: 'Matrix', surname: '', nickname: null }),
    anyRole: true,
  },
  {
    name: 'POST /comments',
    method: 'post',
    path: () => '/comments',
    body: t => ({ gameId: t.gameId, text: `A word ${Math.random()}` }),
    published: true,
    anyRole: true,
  },
  {
    name: 'PATCH /me/preferences',
    method: 'patch',
    path: () => '/me/preferences',
    body: () => ({ view: 'cards' }),
    anyRole: true,
  },
  {
    name: 'GET /me/permissions',
    method: 'get',
    path: () => '/me/permissions',
    anyRole: true,
  },
  {
    name: 'GET /auth/whoami',
    method: 'get',
    path: () => '/auth/whoami',
    anyRole: true,
  },
];

/** 1x1 PNG, enough for the type check by the first bytes. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export const PUBLIC = [
  // Development only: 404 in every other stage (S8.19)
  'POST /auth/dev-sign-in',
  'POST /auth/refresh',
  'POST /auth/sign-out',
  'GET /auth/invitations/:token',
  'GET /auth/google/start',
  'GET /auth/google/callback',
  'GET /games',
  'GET /games/:id',
  'GET /games/duel',
  'GET /games/skipped',
  'GET /games/calendar.ics',
  'GET /games/next.ics',
  'GET /players',
  'GET /players/:id',
  'GET /players/birthdays',
  'GET /players/tournament/:season',
  'GET /users/top-fans',
  'GET /teams',
  'GET /charts/top-players',
  'GET /stats/players',
  'GET /stats/players/:id/games',
  'GET /stats/players/:id/profile',
  'GET /stats/compare',
  'GET /stats/seasons',
  'GET /health',
  'GET /version',
  'GET /features',
  'GET /media',
  'GET /media/:id/file',
  'GET /media/:id/video',
  'GET /media/:id/motion',
  'GET /media/folders',
  'GET /media/covers',
  'GET /avatars/:key/:size',
  'GET /comments',
  'GET /previews/default',
  'GET /previews/games/:season/:number',
  'GET /previews/players/:id',
  'GET /tags',
  'GET /tags/:slug',
  'POST /access-requests',
  'POST /visits',
  'GET /auth/registration',
  'POST /auth/registration',
];

/** The files of dumps carry the name of the database, and every app has its own. */
const seededDump = () =>
  `${process.env.DATABASE_DB}-2026-01-01-000000.archive.gz.age`;

/** An app of its own and the means to build the records a case works on. */
export function useMatrix() {
  let t: TestApp;
  let gameCounter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    // The dump `GET /backups/:name/file` asks for (S6.12)
    const dump = seededDump();
    const dir = process.env.BACKUP_DIR!;
    await writeFile(join(dir, dump), 'age');
    await writeManifest(dir, {
      name: dump,
      at: '2026-01-01T00:00:00.000Z',
      reason: 'manual',
      size: 3,
      sha256: 'x',
      collections: {},
      verified: true,
    });
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(PNG)));
    // Everybody has a Google account with a photo: `POST /me/avatar/google`
    for (const user of await t.model('User').find()) {
      await t.model('User').updateOne(
        { _id: user._id },
        {
          $set: {
            identities: [
              {
                provider: 'google',
                sub: String(user._id),
                picture: 'https://lh3.googleusercontent.com/a',
              },
            ],
          },
        },
      );
    }
  });
  afterAll(() => t.close());

  /** Fresh records for every case, so that DELETE does not break the next one. */
  let editorId: string | undefined;
  async function target(published = false, deleted = false): Promise<Target> {
    const [a, b, free] = await createPlayers(t, 3);

    // The game goes step by step; the other records do not depend on it and are
    // made meanwhile: the matrix builds some 170 targets (S2.9)
    const game = async () => {
      const created = await postGame(
        t,
        gameBody([a.id, b.id], {
          // a unique (season, number) per target, seasons start at 2010
          number: 1 + (gameCounter % 50),
          season: 2010 + Math.floor(gameCounter++ / 50),
          status: published ? 'published' : 'draft',
        }),
      );
      const gameId: string = created.body.data.id;
      if (!published) {
        // On review by somebody else's game: the moderator has confirmed, the admin's vote is
        // taken and does not publish it, the moderator takes back his own (S10.142)
        await t
          .model('Game')
          .updateOne(
            { _id: gameId },
            { $set: { status: 'review', createdBy: 'matrix-creator' } },
          );
        await t
          .api()
          .post(`/rest/games/${gameId}/confirm`)
          .set('Authorization', moderator(t));
        // The admin holds the lease: PATCH and PUT are his to make
        await lockGame(t, gameId);
      }
      const todoId = new Types.ObjectId().toHexString();
      const moderatorUser = await t
        .model('User')
        .findOne({ email: MODERATOR_EMAIL })
        .lean<{ _id: unknown }>();
      await t.model('Game').updateOne(
        { _id: gameId },
        {
          $push: {
            todos: {
              id: todoId,
              text: 'Checked by the matrix',
              place: '',
              createdBy: String(moderatorUser._id),
              createdByName: 'Moderator',
              createdAt: new Date(),
              doneAt: new Date(),
            },
          },
        },
      );
      const asked = await t.model('Game').create({
        number: gameCounter,
        season: 1900,
        playedAt: new Date(),
        status: 'draft',
        teams: [],
        statistics: [],
        todos: [
          { id: 'open', text: 'Asked by the matrix', createdBy: 'matrix' },
        ],
      });
      if (deleted) {
        await markDeleted(t, gameId);
      }
      // Written straight to the database: a draft takes no comments, and nobody approves the own
      // one (S13.7)
      const comment = await t.model('Comment').create({
        gameId,
        authorId: '00000000-0000-4000-8000-000000000000',
        authorName: 'Matrix',
        text: `A comment for the matrix ${gameCounter}`,
      });
      return {
        gameId,
        todoId,
        asked: { gameId: String(asked._id), todoId: 'open' },
        commentId: String(comment._id),
      };
    };

    // A person who registered, and a claim of the person on the free player (S10.91)
    const claimant = async () => {
      const userRole = (
        await t.model('Role').findOne({ name: 'USER' }).lean<any>()
      )._id;
      const id = new Types.UUID();
      await t.model('User').collection.insertOne({
        _id: id,
        name: 'Matrix',
        surname: 'Claimant',
        roles: [userRole],
        tokenVersion: 0,
      });
      const claim = await t
        .model('PlayerClaim')
        .create({ userId: String(id), playerId: free.id });
      return { claimantId: String(id), claimId: String(claim._id) };
    };

    const recordsOfEditor = async () => {
      // Read once: DELETE /me later takes the address of the editor away
      editorId ??= String(
        (await t.model('User').findOne({ email: EDITOR_EMAIL }).lean<any>())
          ._id,
      );
      await t
        .model('PlayerClaim')
        .updateMany(
          { userId: editorId, status: 'pending' },
          { status: 'cancelled' },
        );
      const claim = await t
        .model('PlayerClaim')
        .create({ userId: editorId, playerId: b.id });
      const notification = await t.model('Notification').create({
        accountId: editorId,
        kind: 'question',
        gameId: new Types.ObjectId(),
        by: 'matrix',
        count: 1,
        at: new Date(),
      });
      return {
        editorClaimId: String(claim._id),
        notificationId: String(notification._id),
      };
    };

    // Far from the seasons of the games of the matrix: a closed season takes no changes
    const seasons = async () => {
      const [openSeason, closedSeason] = [2016, 2017];
      const records = SEASON_CLOSE_TASK_KEYS.map(key => ({
        key,
        skipped: true,
        reason: 'Matrix',
        by: 'matrix',
        at: new Date(),
      }));
      for (const [season, closedAt] of [
        [openSeason, null],
        [closedSeason, new Date()],
      ])
        await t
          .model('SeasonClosing')
          .updateOne(
            { _id: season },
            { $set: { records, closedAt, closedBy: 'matrix' } },
            { upsert: true },
          );
      return { openSeason, closedSeason };
    };

    const newTag = async () => {
      const label = `tag${new Types.ObjectId().toHexString()}`;
      const tag = await t.model('Tag').create({ label, names: [label] });
      return String(tag._id);
    };

    const [
      made,
      player,
      media,
      invitation,
      request,
      claimed,
      ofEditor,
      ofSeasons,
    ] = await Promise.all([
      game(),
      t.api().get(`/rest/players/${a.id}`).set('Authorization', bearer(t)),
      t
        .api()
        .post('/rest/media')
        .set('Authorization', bearer(t))
        .attach('file', PNG, 'a.png'),
      t
        .api()
        .post('/rest/auth/invitations')
        .set('Authorization', bearer(t))
        .send({ playerId: a.id }),
      // Straight into the database: the public route is limited per address
      t.model('AccessRequest').create({
        name: 'Matrix',
        surname: 'Request',
        email: `request-${new Types.ObjectId().toHexString()}@sfl.test`,
      }),
      claimant(),
      recordsOfEditor(),
      seasons(),
    ]);
    const [tagId, otherTagId] = await Promise.all([newTag(), newTag()]);
    const ofGame = await t
      .model('Media')
      .create({ file: 'none.png', gameId: new Types.ObjectId(made.gameId) });

    const still = await t
      .model('Media')
      .create({ kind: 'video', source: 'upload', file: 'none.mp4' });

    return {
      ...made,
      ...claimed,
      ...ofEditor,
      ...ofSeasons,
      accessRequestId: String(request._id),
      invitationId: invitation.body.data.id,
      mediaId: media.body.data.id,
      stillVideoId: String(still._id),
      moving: await movingPicture(),
      gameMediaId: String(ofGame._id),
      tagId,
      otherTagId,
      playerId: a.id,
      freePlayerId: free.id,
      userId: player.body.data.user.id,
      playerIds: [a.id, b.id],
    };
  }

  /**
   * One target per kind for the requests the guard turns away (401, 403 by role):
   * they never reach the records, so building ~15 records per case only cost time (S2.9).
   */
  const shared = new Map<string, Promise<Target>>();
  function sharedTarget(c: Case): Promise<Target> {
    const key = `${!!c.published}:${!!c.deleted}`;
    if (!shared.has(key)) shared.set(key, target(c.published, c.deleted));
    return shared.get(key)!;
  }

  const send = (c: Case, tg: Target, headers: Record<string, string> = {}) => {
    const req = t
      .api()
      [c.method](`/rest${c.path(tg)}`)
      .set(headers);
    if (c.upload) return req.attach('file', PNG, 'a.png');
    if (c.video) return req.attach('file', mp4(), 'a.mp4');
    if (c.motion) return req.attach('motion', tg.moving, 'a.webp');
    return c.body ? req.send(c.body(tg)) : req;
  };

  const tokenOf = (role: 'USER' | 'MODERATOR' | 'EDITOR' | 'ADMIN') =>
    ({
      USER: t.userToken,
      MODERATOR: t.moderatorToken,
      EDITOR: t.editorToken,
      ADMIN: t.token,
    })[role];
  const BELOW = {
    MODERATOR: 'USER',
    EDITOR: 'MODERATOR',
    ADMIN: 'EDITOR',
  } as const;

  return {
    get t() {
      return t;
    },
    target,
    sharedTarget,
    send,
    tokenOf,
    BELOW,
  };
}
