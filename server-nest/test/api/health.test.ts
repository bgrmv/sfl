import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { createTestApp, TestApp } from '../helpers/test-app';

// S9.2: an outside service asks this address, so it is public and says nothing about the insides
describe('API: GET /health', () => {
  let t: TestApp;
  let db: NonNullable<Connection['db']>;

  beforeAll(async () => {
    t = await createTestApp();
    db = t.app.get<Connection>(getConnectionToken()).db!;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(() => t.close());

  const DOWN = {
    ok: false,
    error: {
      status: 503,
      code: 'INTERNAL_ERROR',
      message: 'Service unavailable',
    },
  };

  it('answers without a token when the database answers', async () => {
    const command = vi.spyOn(db, 'command');

    const res = await t.api().get('/rest/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, data: { status: 'ok' } });
    expect(command).toHaveBeenCalledOnce();
    expect(command.mock.calls[0][0]).toEqual({ ping: 1 });
  });

  it('answers 503 without the reason when the database fails', async () => {
    vi.spyOn(db, 'command').mockRejectedValue(
      new Error('connect ECONNREFUSED mongodb://user:secret@10.0.0.7:27017'),
    );

    const res = await t.api().get('/rest/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual(DOWN);
  });

  it('answers 503 when the database is silent: the check does not hang', async () => {
    vi.spyOn(db, 'command').mockReturnValue(new Promise(() => undefined));

    const started = Date.now();
    const res = await t.api().get('/rest/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual(DOWN);
    expect(Date.now() - started).toBeLessThan(4000);
  });

  it('answers 200 again when the database is back', async () => {
    vi.spyOn(db, 'command').mockRejectedValueOnce(new Error('down'));

    expect((await t.api().get('/rest/health')).status).toBe(503);
    expect((await t.api().get('/rest/health')).status).toBe(200);
  });
});
