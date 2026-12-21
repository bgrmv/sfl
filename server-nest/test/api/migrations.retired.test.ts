// A migration that was not needed is gone with its route (S11.13): the status does not
// list it as "not applied", and the route answers 404.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: retired migrations', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('convert-players-user-to-uuid is not in the status', async () => {
    const res = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));

    expect(res.status).toBe(200);
    const names = (res.body.data as { name: string }[]).map(m => m.name);
    expect(names).not.toContain('convert-players-user-to-uuid');
  });

  it('convert-players-user-to-uuid has no route', async () => {
    const res = await t
      .api()
      .post('/rest/migrations/convert-players-user-to-uuid')
      .set('Authorization', bearer(t));

    expect(res.status).toBe(404);
  });
});
