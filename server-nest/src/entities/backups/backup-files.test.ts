import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  dumpDate,
  dumpName,
  plainDumps,
  readDumps,
  removePartials,
  writeManifest,
} from './backup-files';

const manifest = (name: string, at: string) => ({
  name,
  at,
  reason: 'manual' as const,
  size: 1,
  sha256: 'x',
  collections: { games: 1 },
  verified: true,
});

describe('files of the dumps (S6.10, S6.12)', () => {
  const at = new Date('2026-12-25T00:50:10.123Z');
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-files-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('puts the database and the time in UTC into the name', () => {
    expect(dumpName('sfl', at)).toBe('sfl-2026-12-25-005010.archive.gz.age');
  });

  it('reads the time back from the name', () => {
    expect(dumpDate('sfl', 'sfl-2026-12-25-005010.archive.gz.age')).toEqual(
      new Date('2026-12-25T00:50:10Z'),
    );
  });

  it.each([
    'notes.txt',
    'sfl-2026-12-25-005010.archive.gz.age.partial',
    'sfl-2026-12-25-0050.archive.gz.age', // a manual backup (S6.1)
    'sfl-test-2026-12-25-005010.archive.gz.age', // another database
    'sfl-2026-99-99-005010.archive.gz.age',
    '../sfl-2026-12-25-005010.archive.gz.age',
  ])('does not take %s for its own dump', name => {
    expect(dumpDate('sfl', name)).toBeNull();
  });

  it('reads the manifests, the newest first, and leaves broken ones out', async () => {
    const old = 'sfl-2026-12-01-000000.archive.gz.age';
    const fresh = 'sfl-2026-12-02-000000.archive.gz.age';
    await writeManifest(dir, manifest(old, '2026-12-01T00:00:00.000Z'));
    await writeManifest(dir, manifest(fresh, '2026-12-02T00:00:00.000Z'));
    await writeFile(
      join(dir, 'sfl-2026-12-03-000000.archive.gz.age.json'),
      '{',
    );
    await writeFile(join(dir, 'other.json'), '{}');

    const dumps = await readDumps(dir, 'sfl');
    expect(dumps.map(d => d.name)).toEqual([fresh, old]);
  });

  it('a folder that is not there holds no dump', async () => {
    expect(await readDumps(join(dir, 'none'), 'sfl')).toEqual([]);
  });

  it('removes half-made files of this database only', async () => {
    await writeFile(join(dir, 'sfl-2026-12-01-000000.archive.gz.partial'), '');
    await writeFile(join(dir, 'notes.partial'), '');
    await removePartials(dir, 'sfl');
    expect(await readdir(dir)).toEqual(['notes.partial']);
  });

  it('finds the dumps that are not encrypted yet', async () => {
    await writeFile(join(dir, 'sfl-2026-12-01-000000.archive.gz'), '');
    await writeFile(join(dir, 'sfl-2026-12-02-000000.archive.gz.age'), '');
    expect((await plainDumps(dir, 'sfl')).map(d => d.name)).toEqual([
      'sfl-2026-12-01-000000.archive.gz',
    ]);
  });
});
