// The guard turns away a request without a token or below the role: 401 and 403.
import { JwtService } from '@nestjs/jwt';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  CLOSED,
  Method,
  PUBLIC,
  useMatrix,
} from '../helpers/access-matrix';
import { bearer, isSuccess } from '../helpers/fixtures';
import { ADMIN_EMAIL, TEST_ACCESS_SECRET, TestApp } from '../helpers/test-app';

describe('API: access matrix', () => {
  const m = useMatrix();
  const { target, sharedTarget, send, tokenOf, BELOW } = m;
  let t: TestApp;

  beforeAll(() => {
    t = m.t;
  });

  let jwt: JwtService;
  beforeAll(() => {
    jwt = t.app.get(JwtService);
  });

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: 401 without a token',
    async (_name, c) => {
      const res = await send(c, await sharedTarget(c));

      expect(res.status).toBe(401);
    },
  );

  it.each(CLOSED.filter(c => !c.anyRole).map(c => [c.name, c] as const))(
    '%s: the role just below the threshold gets 403',
    async (_name, c) => {
      const res = await send(c, await sharedTarget(c), {
        Authorization: `Bearer ${tokenOf(BELOW[c.min ?? 'ADMIN'])}`,
      });

      expect(res.status).toBe(403);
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
