import { dumpDate, dumpName, dumpsToRemove } from './backup-files';

describe('files of the dumps (S6.10)', () => {
  const at = new Date('2026-12-25T00:50:10.123Z');

  it('puts the database and the time in UTC into the name', () => {
    expect(dumpName('sfl', at)).toBe('sfl-2026-12-25-005010.archive.gz');
  });

  it('reads the time back from the name', () => {
    expect(dumpDate('sfl', 'sfl-2026-12-25-005010.archive.gz')).toEqual(
      new Date('2026-12-25T00:50:10Z'),
    );
  });

  it.each([
    'notes.txt',
    'sfl-2026-12-25-005010.archive.gz.partial',
    'sfl-2026-12-25-0050.archive.gz.age', // a manual backup (S6.1)
    'sfl-test-2026-12-25-005010.archive.gz', // another database
    'sfl-2026-99-99-005010.archive.gz',
  ])('does not take %s for its own dump', name => {
    expect(dumpDate('sfl', name)).toBeNull();
  });

  it('keeps the newest dumps and never touches other files', () => {
    const names = [
      'sfl-2026-12-08-000000.archive.gz',
      'sfl-2026-12-22-000000.archive.gz',
      'sfl-2026-12-01-000000.archive.gz',
      'sfl-2026-12-15-000000.archive.gz',
      'sfl-2020-01-01-0000.archive.gz.age',
      'notes.txt',
    ];
    expect(dumpsToRemove('sfl', names, 2).sort()).toEqual([
      'sfl-2026-12-01-000000.archive.gz',
      'sfl-2026-12-08-000000.archive.gz',
    ]);
  });

  it('removes nothing while there are not more dumps than are kept', () => {
    expect(
      dumpsToRemove('sfl', ['sfl-2026-12-01-000000.archive.gz'], 8),
    ).toEqual([]);
  });
});
