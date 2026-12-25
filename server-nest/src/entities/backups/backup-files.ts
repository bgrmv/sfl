const EXT = '.archive.gz';
const STAMP = /^(\d{4}-\d\d-\d\d)-(\d\d)(\d\d)(\d\d)$/;

/** `<database>-2026-12-25-005010.archive.gz`, the time is UTC. */
export function dumpName(db: string, at: Date): string {
  const [day, time] = at.toISOString().slice(0, 19).split('T');
  return `${db}-${day}-${time.replaceAll(':', '')}${EXT}`;
}

/** When the dump was made; null: the file is not a dump of this database made by the schedule. */
export function dumpDate(db: string, name: string): Date | null {
  if (!name.startsWith(`${db}-`) || !name.endsWith(EXT)) return null;
  const parts = STAMP.exec(name.slice(db.length + 1, -EXT.length));
  if (!parts) return null;
  const [, day, h, m, s] = parts;
  const at = new Date(`${day}T${h}:${m}:${s}Z`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** The dumps of this database, the newest first; other files are left out. */
export function dumpsOf(db: string, names: readonly string[]) {
  return names
    .flatMap(name => {
      const at = dumpDate(db, name);
      return at ? [{ name, at }] : [];
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime());
}

export const dumpsToRemove = (
  db: string,
  names: readonly string[],
  keep: number,
): string[] =>
  dumpsOf(db, names)
    .slice(keep)
    .map(({ name }) => name);
