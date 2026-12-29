// Dumps of the database from the admin and before a migration (S6.12). The programs are
// stand-ins: the access matrix (access*.test.ts) holds who may call the routes.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { AgeEncryptor } from '../../src/entities/backups/age-encryptor';
import { MongoDumper } from '../../src/entities/backups/mongo-dumper';
import { RestoreCheck } from '../../src/entities/backups/restore-check';
import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: dumps of the database', () => {
  let t: TestApp;
  let dumper: MongoDumper;
  let check: RestoreCheck;

  beforeAll(async () => {
    t = await createTestApp({
      BACKUP_ENABLED: 'true',
      BACKUP_START_GAP_HOURS: '0',
    });
  });
  afterAll(() => t.close());

  beforeEach(() => {
    dumper = t.app.get(MongoDumper, { strict: false });
    check = t.app.get(RestoreCheck, { strict: false });
    const encryptor = t.app.get(AgeEncryptor, { strict: false });
    vi.spyOn(dumper, 'dump').mockImplementation(file => writeFile(file, 'all'));
    vi.spyOn(encryptor, 'encrypt').mockImplementation((_, file) =>
      writeFile(file, 'sealed'),
    );
    vi.spyOn(check, 'restore').mockImplementation(() => check.count());
  });

  const state = async () => {
    const res = await t
      .api()
      .get('/rest/backups')
      .set('Authorization', bearer(t));
    return res.body.data;
  };
  const finished = () =>
    vi.waitFor(async () => expect((await state()).running).toBe(false));
  const migrate = (body: object) =>
    t
      .api()
      .post('/rest/migrations/ensure-roles')
      .set('Authorization', bearer(t))
      .send(body);

  it('makes a dump by the button, lists and downloads it, and writes both down', async () => {
    await finished();
    const res = await t
      .api()
      .post('/rest/backups')
      .set('Authorization', bearer(t));
    expect(res.status).toBe(202);
    await finished();

    const { dumps, stale } = await state();
    const made = dumps.find((d: { reason: string }) => d.reason === 'manual');
    expect(made).toMatchObject({ verified: true, size: 6 });
    expect(made.collections.users).toBeGreaterThan(0);
    expect(stale).toBe(false);

    const file = await t
      .api()
      .get(`/rest/backups/${made.name}/file`)
      .set('Authorization', bearer(t))
      .buffer()
      .parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    expect(file.body.toString()).toBe('sealed');
    expect(file.headers['content-disposition']).toContain(made.name);

    const log = await t
      .model('Audit')
      .find({ route: /^\/rest\/backups/ })
      .lean();
    expect(log.map(entry => `${entry.method} ${entry.route}`).sort()).toEqual([
      'GET /rest/backups/:name/file',
      'POST /rest/backups',
    ]);
  });

  it('a second button during a dump is refused, not queued', async () => {
    await finished();
    let release = () => undefined as void;
    vi.spyOn(dumper, 'dump').mockImplementation(
      file =>
        new Promise(done => {
          release = () => void writeFile(file, 'all').then(done);
        }),
    );
    const press = () =>
      t.api().post('/rest/backups').set('Authorization', bearer(t));

    expect((await press()).status).toBe(202);
    expect((await press()).status).toBe(409);
    expect((await state()).running).toBe(true);
    const run = await migrate({ apply: true });
    expect(run.status).toBe(409);

    await vi.waitFor(() => expect(dumper.dump).toHaveBeenCalled());
    release();
    await finished();
  });

  it.each(['nothing', '..%2F..%2Fetc%2Fpasswd', 'dump.lock'])(
    'does not give %s',
    async name => {
      const res = await t
        .api()
        .get(`/rest/backups/${name}/file`)
        .set('Authorization', bearer(t));
      expect(res.status).toBe(404);
    },
  );

  it('a migration with apply makes a dump first, a dry run does not', async () => {
    await finished();
    vi.mocked(dumper.dump).mockClear();
    expect((await migrate({})).status).toBe(201);
    expect(dumper.dump).not.toHaveBeenCalled();

    expect((await migrate({ apply: true })).status).toBe(201);
    expect(dumper.dump).toHaveBeenCalledTimes(1);
    const { dumps } = await state();
    expect(
      dumps.some((d: { reason: string }) => d.reason === 'premigration'),
    ).toBe(true);
  });

  it('without a dump the migration does not start', async () => {
    await finished();
    // Another second: the manifest of the dump before is not overwritten
    await new Promise(done => setTimeout(done, 1100));
    vi.spyOn(dumper, 'dump').mockRejectedValue(new Error('no mongodump'));
    const ledger = () => t.model('MigrationRecord').countDocuments();
    const before = await ledger();

    const res = await migrate({ apply: true });

    expect(res.status).toBe(503);
    expect(await ledger()).toBe(before);
    expect((await state()).lastError.text).toContain('no mongodump');
  });

  it('keeps the folder clean of plain files', async () => {
    await finished();
    const { readdir } = await import('node:fs/promises');
    const names = await readdir(join(process.env.BACKUP_DIR!));
    expect(names.filter(name => name.endsWith('.partial'))).toEqual([]);
  });
});
