import type { BackupDump } from '@sfl/schemas';
import { backupDumpSchema } from '@sfl/schemas';
import { readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** The names of the files of the dumps and the manifests beside them (S6.12). */

export const PARTIAL = '.partial';
/** Encrypted to the public key of the owner. */
const EXT = '.archive.gz.age';
/** The dumps made before the encryption (S6.10). */
export const PLAIN_EXT = '.archive.gz';
const MANIFEST = '.json';
const STAMP = /^(\d{4}-\d\d-\d\d)-(\d\d)(\d\d)(\d\d)$/;

/** `<database>-2026-12-25-005010.archive.gz.age`, the time is UTC. */
export function dumpName(db: string, at: Date): string {
  const [day, time] = at.toISOString().slice(0, 19).split('T');
  return `${db}-${day}-${time.replaceAll(':', '')}${EXT}`;
}

/** When the dump was made; null: the name is not of a dump of this database made by the server. */
export function dumpDate(db: string, name: string, ext = EXT): Date | null {
  if (!name.startsWith(`${db}-`) || !name.endsWith(ext)) return null;
  const parts = STAMP.exec(name.slice(db.length + 1, -ext.length));
  if (!parts) return null;
  const [, day, h, m, s] = parts;
  const at = new Date(`${day}T${h}:${m}:${s}Z`);
  return Number.isNaN(at.getTime()) ? null : at;
}

const namesIn = (dir: string) =>
  readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });

/** The manifests of the dumps of this database, the newest first; a broken one is left out. */
export async function readDumps(
  dir: string,
  db: string,
): Promise<BackupDump[]> {
  const names = (await namesIn(dir)).filter(
    name =>
      name.endsWith(MANIFEST) && dumpDate(db, name.slice(0, -MANIFEST.length)),
  );
  const dumps = await Promise.all(
    names.map(async name => {
      try {
        const text = await readFile(join(dir, name), 'utf8');
        return backupDumpSchema.parse(JSON.parse(text));
      } catch {
        return null;
      }
    }),
  );
  return dumps
    .filter((dump): dump is BackupDump => dump !== null)
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function writeManifest(dir: string, dump: BackupDump) {
  const file = join(dir, dump.name + MANIFEST);
  await writeFile(file + PARTIAL, JSON.stringify(dump, null, 2), {
    mode: 0o600,
  });
  await rename(file + PARTIAL, file);
}

export async function removeDump(dir: string, name: string) {
  await rm(join(dir, name), { force: true });
  await rm(join(dir, name + MANIFEST), { force: true });
}

/** A server stopped in the middle leaves half-made files, one of them not encrypted. */
export async function removePartials(dir: string, db: string) {
  for (const name of await namesIn(dir)) {
    if (name.endsWith(PARTIAL) && name.startsWith(`${db}-`)) {
      await rm(join(dir, name), { force: true });
    }
  }
}

/** The dumps of S6.10 that are not encrypted yet. */
export async function plainDumps(dir: string, db: string) {
  return (await namesIn(dir)).flatMap(name => {
    const at = dumpDate(db, name, PLAIN_EXT);
    return at ? [{ name, at }] : [];
  });
}
