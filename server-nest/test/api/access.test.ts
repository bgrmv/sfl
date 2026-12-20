import { Types } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import {
  createTestApp,
  TestApp,
  ADMIN_EMAIL,
  EDITOR_EMAIL,
  TEST_ACCESS_SECRET,
} from '../helpers/test-app';
import {
  bearer,
  createPlayers,
  gameBody,
  isSuccess,
  lockGame,
  moderator,
  postGame,
} from '../helpers/fixtures';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface Target {
  gameId: string;
  /** A closed item of the to-do list of the game (S10.99): the confirmation still goes. */
  todoId: string;
  mediaId: string;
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
  playerIds: [string, string];
}

interface Case {
  name: string;
  method: Method;
  path: (t: Target) => string;
  body?: (t: Target) => object;
  /** A photo goes as multipart: the file and the fields. */
  upload?: boolean;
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
const CLOSED: Case[] = [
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
    name: 'POST /games/:id/todos',
    min: 'EDITOR',
    method: 'post',
    path: t => `/games/${t.gameId}/todos`,
    body: () => ({ text: 'The matrix asks' }),
  },
  {
    name: 'PATCH /games/:id/todos/:todoId',
    min: 'EDITOR',
    method: 'patch',
    path: t => `/games/${t.gameId}/todos/${t.todoId}`,
    body: () => ({ done: true }),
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
    name: 'DELETE /games/:id',
    min: 'EDITOR',
    method: 'delete',
    path: t => `/games/${t.gameId}`,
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
    body: t => ({ nickname: 'Matrix', user: { id: t.userId } }),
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
    name: 'POST /migrations/convert-players-user-to-uuid',
    method: 'post',
    path: () => '/migrations/convert-players-user-to-uuid',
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
    name: 'POST /media',
    min: 'MODERATOR',
    method: 'post',
    path: () => '/media',
    upload: true,
  },
  { name: 'GET /audit', method: 'get', path: () => '/audit' },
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
  { name: 'GET /me', method: 'get', path: () => '/me', anyRole: true },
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

const PUBLIC = [
  // Development only: 404 in every other stage (S8.19)
  'POST /auth/dev-sign-in',
  'POST /auth/refresh',
  'POST /auth/sign-out',
  'GET /auth/invitations/:token',
  'GET /auth/google/start',
  'GET /auth/google/callback',
  'GET /games',
  'GET /games/:id',
  'GET /players',
  'GET /players/:id',
  'GET /teams',
  'GET /charts/top-players',
  'GET /version',
  'GET /media',
  'GET /media/:id/file',
  'GET /comments',
  'POST /access-requests',
  'GET /auth/registration',
  'POST /auth/registration',
];

let gameCounter = 0;

describe('API: access matrix', () => {
  let t: TestApp;
  let jwt: JwtService;

  beforeAll(async () => {
    t = await createTestApp();
    jwt = t.app.get(JwtService);
  });

  afterAll(() => t.close());

  /** Fresh records for every case, so that DELETE does not break the next one. */
  let editorId: string | undefined;
  async function target(published = false, deleted = false): Promise<Target> {
    const [a, b, free] = await createPlayers(t, 3);
    const game = await postGame(
      t,
      gameBody([a.id, b.id], {
        // a unique (season, number) per target, seasons start at 2010
        number: 1 + (gameCounter % 50),
        season: 2010 + Math.floor(gameCounter++ / 50),
        status: published ? 'published' : 'draft',
      }),
    );
    if (!published) {
      // The moderator has confirmed: the admin is the second one, or takes back what is not his
      await t
        .api()
        .post(`/rest/games/${game.body.data.id}/confirm`)
        .set('Authorization', moderator(t));
      // The admin holds the lease: PATCH and PUT are his to make
      await lockGame(t, game.body.data.id);
    }
    const todoId = new Types.ObjectId().toHexString();
    await t.model('Game').updateOne(
      { _id: game.body.data.id },
      {
        $push: {
          todos: {
            id: todoId,
            text: 'Checked by the matrix',
            place: '',
            createdBy: 'matrix',
            createdByName: 'Matrix',
            createdAt: new Date(),
            doneAt: new Date(),
          },
        },
      },
    );
    if (deleted) {
      await t
        .api()
        .delete(`/rest/games/${game.body.data.id}`)
        .set('Authorization', bearer(t));
    }
    const player = (
      await t.api().get(`/rest/players/${a.id}`).set('Authorization', bearer(t))
    ).body.data;

    const media = await t
      .api()
      .post('/rest/media')
      .set('Authorization', bearer(t))
      .attach('file', PNG, 'a.png');

    const comment = await t
      .api()
      .post('/rest/comments')
      .set('Authorization', bearer(t))
      .send({
        gameId: game.body.data.id,
        text: `A comment for the matrix ${gameCounter}`,
      });

    const invitation = await t
      .api()
      .post('/rest/auth/invitations')
      .set('Authorization', bearer(t))
      .send({ playerId: a.id });

    // Straight into the database: the public route is limited per address
    const request = await t.model('AccessRequest').create({
      name: 'Matrix',
      surname: 'Request',
      email: `request-${new Types.ObjectId().toHexString()}@sfl.test`,
    });

    // A person who registered, and a claim of the person on the free player (S10.91)
    const userRole = (
      await t.model('Role').findOne({ name: 'USER' }).lean<any>()
    )._id;
    const claimant = new Types.UUID();
    await t.model('User').collection.insertOne({
      _id: claimant,
      name: 'Matrix',
      surname: 'Claimant',
      roles: [userRole],
      tokenVersion: 0,
    });
    const claim = await t
      .model('PlayerClaim')
      .create({ userId: String(claimant), playerId: free.id });
    // Read once: DELETE /me later takes the address of the editor away
    editorId ??= String(
      (await t.model('User').findOne({ email: EDITOR_EMAIL }).lean<any>())._id,
    );
    await t
      .model('PlayerClaim')
      .updateMany(
        { userId: editorId, status: 'pending' },
        { status: 'cancelled' },
      );
    const editorClaim = await t
      .model('PlayerClaim')
      .create({ userId: editorId, playerId: b.id });

    return {
      claimantId: String(claimant),
      claimId: String(claim._id),
      editorClaimId: String(editorClaim._id),
      accessRequestId: String(request._id),
      invitationId: invitation.body.data.id,
      gameId: game.body.data.id,
      todoId,
      mediaId: media.body.data.id,
      commentId: comment.body.data.id,
      playerId: a.id,
      freePlayerId: free.id,
      userId: player.user.id,
      playerIds: [a.id, b.id],
    };
  }

  const send = (c: Case, tg: Target, headers: Record<string, string> = {}) => {
    const req = t
      .api()
      [c.method](`/rest${c.path(tg)}`)
      .set(headers);
    if (c.upload) return req.attach('file', PNG, 'a.png');
    return c.body ? req.send(c.body(tg)) : req;
  };

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: 401 without a token',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted));

      expect(res.status).toBe(401);
    },
  );

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: success with a token',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization:
          c.as === 'moderator'
            ? moderator(t)
            : c.as === 'editor'
              ? `Bearer ${t.editorToken}`
              : bearer(t),
      });

      expect(isSuccess(res.status), `${c.name} answered ${res.status}`).toBe(
        true,
      );
    },
  );

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: a plain USER gets 403 (2xx where any role is allowed)',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization: `Bearer ${t.userToken}`,
      });

      expect(
        c.userStatus
          ? res.status === c.userStatus
          : c.anyRole
            ? isSuccess(res.status)
            : res.status === 403,
        `${c.name} answered ${res.status}`,
      ).toBe(true);
    },
  );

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

  it.each(CLOSED.filter(c => !c.anyRole).map(c => [c.name, c] as const))(
    '%s: the role just below the threshold gets 403',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization: `Bearer ${tokenOf(BELOW[c.min ?? 'ADMIN'])}`,
      });

      expect(res.status).toBe(403);
    },
  );

  it.each(CLOSED.filter(c => c.min).map(c => [c.name, c] as const))(
    '%s: the threshold role is let in',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization: `Bearer ${tokenOf(c.min!)}`,
      });

      // Past the role check: the rules of the game (the lease, two confirmations) may still say 409
      expect([401, 403]).not.toContain(res.status);
    },
  );

  it('a plain USER changes nothing: the records are still there', async () => {
    const tg = await target();
    const headers = { Authorization: `Bearer ${t.userToken}` };

    await t.api().delete(`/rest/players/${tg.playerId}`).set(headers);
    await t.api().delete(`/rest/games/${tg.gameId}`).set(headers);
    await t
      .api()
      .patch(`/rest/players/${tg.playerId}`)
      .set(headers)
      .send({ nickname: 'hacked' });

    const player = await t.api().get(`/rest/players/${tg.playerId}`);
    const game = await t
      .api()
      .get(`/rest/games/${tg.gameId}`)
      .set('Authorization', bearer(t));
    expect(player.body.data.nickname).not.toBe('hacked');
    expect(game.body.data).toMatchObject({ id: tg.gameId });
  });

  it('the matrix covers every route that is not public', () => {
    const covered = CLOSED.map(c => c.name);
    const router = (
      t.app.getHttpServer()._events.request.router as { stack: any[] }
    ).stack.flatMap(layer =>
      layer.route
        ? [layer.route]
        : (layer.handle?.stack?.map((l: any) => l.route).filter(Boolean) ?? []),
    );

    // Only the API: serve-static adds its own catch-all route for `public/`
    const all = router
      .filter((r: any) => r.path.startsWith('/rest'))
      .flatMap((r: any) =>
        Object.keys(r.methods).map(
          m => `${m.toUpperCase()} ${r.path.replace(/^\/rest/, '')}`,
        ),
      );
    const closed = all.filter((route: string) => !PUBLIC.includes(route));

    expect(closed.sort()).toEqual(covered.sort());
  });

  it.each(PUBLIC)('%s: is reachable without a token', async route => {
    const [method, path] = route.split(' ');
    const res = await t
      .api()
      [method.toLowerCase() as Method](
        `/rest${path.replace(':id', '64b7f0f0f0f0f0f0f0f0f0f0')}`,
      );

    // The guard lets /auth/refresh in; the route itself needs the cookie and says 401 by design
    if (route === 'POST /auth/refresh') {
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      return;
    }

    expect(res.status).not.toBe(401);
  });

  describe('tokens', () => {
    const open = (headers: Record<string, string>) =>
      t.api().get('/rest/auth/whoami').set(headers);

    it('whoami returns the user of the token', async () => {
      const res = await open({ Authorization: bearer(t) });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        email: ADMIN_EMAIL,
        roles: ['ADMIN'],
      });
    });

    it('rejects a garbage token', async () => {
      expect((await open({ Authorization: 'Bearer garbage' })).status).toBe(
        401,
      );
    });

    it('rejects a token signed with another secret', async () => {
      const forged = await jwt.signAsync(
        { email: ADMIN_EMAIL },
        { secret: 'not-the-secret', algorithm: 'HS512' },
      );

      expect((await open({ Authorization: `Bearer ${forged}` })).status).toBe(
        401,
      );
    });

    it('rejects an expired token', async () => {
      const expired = await jwt.signAsync(
        { email: ADMIN_EMAIL },
        {
          secret: TEST_ACCESS_SECRET,
          expiresIn: '-10s',
          algorithm: 'HS512',
          issuer: 'sfl-api',
          audience: 'sfl-access',
        },
      );

      expect((await open({ Authorization: `Bearer ${expired}` })).status).toBe(
        401,
      );
    });

    it('a refresh cookie alone opens no route but /auth/refresh', async () => {
      const { cookie: session } = await t.signIn(ADMIN_EMAIL);
      const refreshed = await t
        .api()
        .post('/rest/auth/refresh')
        .set('Cookie', session);
      const cookie = refreshed.headers['set-cookie'];
      expect(String(cookie)).toContain('refreshToken=');
      expect(String(cookie)).toContain('HttpOnly');
      expect(String(cookie)).toContain('Path=/rest/auth');

      expect(
        (await t.api().get('/rest/auth/whoami').set('Cookie', cookie)).status,
      ).toBe(401);
      expect(
        (await t.api().post('/rest/auth/refresh').set('Cookie', cookie)).status,
      ).toBe(201);
    });
  });

  describe('sign-in and sign-out', () => {
    it('there is no sign-in with a password (S8.19)', async () => {
      const res = await t
        .api()
        .post('/rest/auth/sign-in')
        .send({ email: ADMIN_EMAIL, password: 'admin-password' });

      expect(res.status).toBe(404);
    });

    it('dev sign-in does not exist outside development', async () => {
      const res = await t.api().post('/rest/auth/dev-sign-in').send({});

      expect(res.status).toBe(404);
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('sign-out clears the refresh cookie', async () => {
      const res = await t.api().post('/rest/auth/sign-out');

      expect(isSuccess(res.status)).toBe(true);
      expect(res.body.data).toEqual({ accessToken: null });
      const cookie = String(res.headers['set-cookie']);
      const expires = new Date(/Expires=([^;]+)/.exec(cookie)![1]);
      expect(expires.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    });
  });

  describe('invalid body with a valid token: 400', () => {
    it('POST /teams', async () => {
      const res = await t
        .api()
        .post('/rest/teams')
        .set('Authorization', bearer(t))
        .send({ name: 'x' });

      expect(res.status).toBe(400);
    });
  });
});
