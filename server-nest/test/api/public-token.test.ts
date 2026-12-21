// A public route with a bad access token (S8.30): 401, so that the client takes a new
// token and asks again, not a quietly cut answer (a draft that "does not exist").
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import {
  ADMIN_EMAIL,
  createTestApp,
  TEST_ACCESS_SECRET,
  TestApp,
} from '../helpers/test-app';

describe('API: a public route with a bad access token (S8.30)', () => {
  let t: TestApp;
  let expired: string;
  const draft = { season: 2027, number: 4 };
  const findDraft = () =>
    t.api().get(`/rest/games?season=${draft.season}&number=${draft.number}`);

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    const created = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(
        gameBody([players[0].id, players[1].id], {
          ...draft,
          playedAt: '2026-12-26T10:00:00.000Z',
          status: 'draft',
        }),
      );
    expect(created.status).toBe(201);

    const admin = await t.model('User').findOne({ email: ADMIN_EMAIL }).lean();
    expired = await t.app.get(JwtService).signAsync(
      { _id: String(admin._id), roles: ['ADMIN'] },
      {
        secret: TEST_ACCESS_SECRET,
        expiresIn: '-10s',
        algorithm: 'HS512',
        issuer: 'sfl-api',
        audience: 'sfl-access',
      },
    );
  });
  afterAll(() => t.close());

  it('an expired token answers 401 invalid_token, not a list without the draft', async () => {
    const res = await findDraft().set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.headers['www-authenticate']).toBe(
      'Bearer error="invalid_token"',
    );
  });

  it('a garbage token answers 401 as well', async () => {
    const res = await findDraft().set('Authorization', 'Bearer garbage');

    expect(res.status).toBe(401);
  });

  it('without a token the route stays public: the draft is not shown', async () => {
    const res = await findDraft();

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('a valid token of the staff sees the draft', async () => {
    const res = await findDraft().set('Authorization', bearer(t));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  it('the refresh works with an expired token in the header: it lives on the cookie', async () => {
    const { cookie } = await t.signIn(ADMIN_EMAIL);

    const res = await t
      .api()
      .post('/rest/auth/refresh')
      .set('Authorization', `Bearer ${expired}`)
      .set('Cookie', cookie);

    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
  });

  it('the sign-out works with an expired token in the header', async () => {
    const { cookie } = await t.signIn(ADMIN_EMAIL);

    const res = await t
      .api()
      .post('/rest/auth/sign-out')
      .set('Authorization', `Bearer ${expired}`)
      .set('Cookie', cookie);

    expect(res.status).toBe(201);
  });
});
