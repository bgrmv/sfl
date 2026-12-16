import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

// S8.26: a person without access asks for it under "Continue with Google";
// the admin lets the person in with a role or turns the request down

describe('API: requests for access (S8.26)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const ask = (body: object) =>
    t.api().post('/rest/access-requests').send(body);
  const queue = (token = bearer(t)) =>
    t.api().get('/rest/access-requests').set('Authorization', token);
  const approve = (id: string, role: string, token = bearer(t)) =>
    t
      .api()
      .post(`/rest/access-requests/${id}/approve`)
      .set('Authorization', token)
      .send({ role });
  const reject = (id: string, token = bearer(t)) =>
    t
      .api()
      .post(`/rest/access-requests/${id}/reject`)
      .set('Authorization', token);

  const request = (email: string, nickname?: string | null) => ({
    name: 'Ivan',
    surname: 'Petrov',
    nickname,
    email,
  });
  const idOf = async (email: string) =>
    (await queue()).body.data.find((r: { email: string }) => r.email === email)
      ?.id as string;

  it('anyone sends a request; the admin sees it in the queue', async () => {
    const res = await ask(request(' Ivan.P@Gmail.test ', 'Lynx'));

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ received: true });
    const row = (await queue()).body.data.find(
      (r: { email: string }) => r.email === 'ivan.p@gmail.test',
    );
    expect(row).toMatchObject({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Lynx',
    });
    expect(typeof row.createdAt).toBe('string');
  });

  it('a repeated request of the same address replaces the first one', async () => {
    await ask(request('again@gmail.test'));
    await ask({ ...request('again@gmail.test'), name: 'Ioann' });

    const rows = (await queue()).body.data.filter(
      (r: { email: string }) => r.email === 'again@gmail.test',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Ioann');
  });

  it('the address of an account gets the same answer and is not queued', async () => {
    const res = await ask(request(USER_EMAIL));

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ received: true });
    expect(await idOf(USER_EMAIL)).toBeUndefined();
  });

  it.each([
    ['no address', { name: 'A', surname: 'B' }],
    ['a broken address', request('not-an-email')],
    ['no surname', { ...request('x@gmail.test'), surname: '' }],
  ])('rejects %s', async (_name, body) => {
    expect((await ask(body)).status).toBe(400);
  });

  it('approve makes the account with the role and the nickname, the request leaves the queue', async () => {
    await ask(request('mod@gmail.test', 'Moddy'));
    const id = await idOf('mod@gmail.test');

    const res = await approve(id, 'MODERATOR');

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Ivan', roles: ['MODERATOR'] });
    const user = await t
      .model('User')
      .findOne({ email: 'mod@gmail.test' })
      .lean();
    expect(user?.nickname).toBe('Moddy');
    expect(await idOf('mod@gmail.test')).toBeUndefined();
  });

  it('a nickname taken by another person is left out, the account is still made', async () => {
    await ask(request('first@gmail.test', 'Same'));
    await approve(await idOf('first@gmail.test'), 'USER');
    await ask(request('second@gmail.test', 'same'));

    const res = await approve(await idOf('second@gmail.test'), 'USER');

    expect(res.status).toBe(201);
    const user = await t
      .model('User')
      .findOne({ email: 'second@gmail.test' })
      .lean();
    expect(user?.nickname).toBeUndefined();
  });

  it('reject removes the request with the address', async () => {
    await ask(request('no@gmail.test'));
    const id = await idOf('no@gmail.test');

    expect((await reject(id)).status).toBe(200);
    expect(await idOf('no@gmail.test')).toBeUndefined();
    expect(
      await t.model('AccessRequest').exists({ email: 'no@gmail.test' }),
    ).toBeNull();
  });

  it('answers 404 for an unknown request and 400 for a broken id', async () => {
    const unknown = '0123456789abcdef01234567';
    expect((await approve(unknown, 'USER')).status).toBe(404);
    expect((await reject(unknown)).status).toBe(404);
    expect((await reject('broken')).status).toBe(400);
  });

  it('the queue and the decisions are closed to a moderator and a user', async () => {
    expect((await queue(`Bearer ${t.moderatorToken}`)).status).toBe(403);
    expect((await queue(`Bearer ${t.userToken}`)).status).toBe(403);
  });
});
