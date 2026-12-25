import { mongo, type Connection, type Schema } from 'mongoose';
import { HISTORY_LIMIT } from '@sfl/domain';
import { contentOf } from '../entities/games/game-history';
import type { IGame } from '../entities/games/game.schema';

/**
 * The audit of the data (S4.4): what the documents of each collection hold, how
 * they differ from the schemas of the code, broken references, duplicates and
 * values outside an enum. Read only. The report has counts, field names and
 * ids, never values: it is safe to paste even from a copy of production.
 */

export interface FieldProfile {
  /** Share of the documents that have the field, 0..1. */
  share: number;
  /** How many documents have each type at this path. */
  types: Record<string, number>;
}
export interface CollectionProfile {
  count: number;
  fields: Record<string, FieldProfile>;
}

const typeOf = (value: unknown): string => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value instanceof Date) return 'date';
  if (typeof value === 'object') {
    const name = (value as { _bsontype?: string })._bsontype;
    if (name) return name.toLowerCase();
    return 'object';
  }
  return typeof value;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeOf(value) === 'object';

/** Every path of a document with the type at it; arrays of objects are walked into. */
function pathsOf(
  doc: Record<string, unknown>,
  prefix = '',
  depth = 0,
  out = new Map<string, Set<string>>(),
) {
  for (const [key, value] of Object.entries(doc)) {
    const path = prefix + key;
    const types = out.get(path) ?? new Set<string>();
    types.add(typeOf(value));
    out.set(path, types);
    if (depth >= 3) continue;
    if (isPlainObject(value)) pathsOf(value, `${path}.`, depth + 1, out);
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isPlainObject(item)) pathsOf(item, `${path}.`, depth + 1, out);
      }
    }
  }
  return out;
}

export function profileDocuments(
  docs: readonly Record<string, unknown>[],
): CollectionProfile {
  const fields: Record<string, FieldProfile> = {};
  const seen: Record<string, number> = {};
  for (const doc of docs) {
    for (const [path, types] of pathsOf(doc)) {
      seen[path] = (seen[path] ?? 0) + 1;
      const field = (fields[path] ??= { share: 0, types: {} });
      for (const type of types)
        field.types[type] = (field.types[type] ?? 0) + 1;
    }
  }
  for (const path of Object.keys(fields)) {
    fields[path].share = docs.length
      ? Math.round((seen[path] / docs.length) * 1000) / 1000
      : 0;
  }
  return { count: docs.length, fields };
}

interface PathInfo {
  path: string;
  instance: string;
  ref?: string;
  enumValues?: string[];
}

/** The paths of a schema, with the subdocuments of arrays and nested schemas. */
function walk(schema: Schema, prefix = ''): PathInfo[] {
  const out: PathInfo[] = [];
  schema.eachPath((path, type: any) => {
    const full = prefix + path;
    if (type.schema) {
      out.push({ path: full, instance: type.instance });
      out.push(...walk(type.schema, `${full}.`));
      return;
    }
    const caster = type.caster ?? type.embeddedSchemaType;
    const ref = type.options?.ref ?? caster?.options?.ref;
    const enumValues = (type.enumValues ?? caster?.enumValues) as
      string[] | undefined;
    out.push({
      path: full,
      instance: type.instance,
      ...(ref ? { ref: typeof ref === 'string' ? ref : String(ref) } : {}),
      ...(enumValues?.length ? { enumValues } : {}),
    });
  });
  return out;
}

export const schemaPaths = (schema: Schema) => walk(schema).map(p => p.path);

/**
 * Fields in the data that the schema does not know. Below a field of type
 * Object (Mixed) anything is allowed, so nothing there is reported.
 */
export function unknownFields(
  profile: CollectionProfile,
  schema: Schema,
): string[] {
  const info = walk(schema);
  const known = new Set(info.map(p => p.path));
  const mixed = info.filter(p => p.instance === 'Mixed').map(p => `${p.path}.`);
  return Object.keys(profile.fields)
    .filter(path => !known.has(path))
    .filter(path => !mixed.some(m => path.startsWith(m)))
    .filter(path => path !== '_id' && path !== '__v')
    .sort();
}

export const refPaths = (schema: Schema) =>
  walk(schema)
    .filter(p => p.ref)
    .map(p => ({ path: p.path, ref: p.ref! }));

export const enumPaths = (schema: Schema) =>
  walk(schema)
    .filter(p => p.enumValues)
    .map(p => ({ path: p.path, values: p.enumValues! }));

/** The values at a dotted path, through arrays; empty ones are left out. */
export function valuesAt(doc: unknown, path: string): unknown[] {
  const [head, ...rest] = path.split('.');
  if (Array.isArray(doc)) return doc.flatMap(item => valuesAt(item, path));
  if (!isPlainObject(doc)) return [];
  const value = doc[head];
  if (!rest.length) {
    if (Array.isArray(value)) return value.filter(v => v != null && v !== '');
    return value == null || value === '' ? [] : [value];
  }
  return valuesAt(value, rest.join('.'));
}

/** Sizes of the groups of equal values, case and spaces aside; the values stay out. */
export function duplicateGroups(values: readonly unknown[]) {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value == null) continue;
    const key = String(value).trim().toLowerCase();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const groups = [...counts.values()].filter(n => n > 1);
  return {
    groups: groups.length,
    documents: groups.reduce((a, b) => a + b, 0),
  };
}

export interface AuditReport {
  collections: Record<
    string,
    CollectionProfile & { model?: string; unknownFields: string[] }
  >;
  /** Collections that no model of the code describes. */
  withoutModel: string[];
  brokenReferences: {
    model: string;
    path: string;
    ref: string;
    missing: number;
    /** Up to 10 ids of documents with the broken reference. */
    examples: string[];
  }[];
  outsideEnum: { model: string; path: string; documents: number }[];
  duplicates: Record<string, { groups: number; documents: number }>;
  /** What the history of a game weighs in bytes (S10.158): one version, and a full history. */
  gameHistory: {
    games: number;
    version: { average: number; max: number };
    full: { average: number; max: number };
  };
  accounts: {
    playersWithoutUser: number;
    usersWithoutPlayer: number;
    usersWithoutSignIn: number;
  };
}

const idOf = (value: unknown) => String(value);

/** The weight of a version of each game as it is now, and of a history of `HISTORY_LIMIT` such. */
export function gameHistorySize(
  games: readonly Record<string, unknown>[],
): AuditReport['gameHistory'] {
  const sizes = games
    .filter(g => g.playedAt)
    .map(g => {
      const at = new Date();
      const version = {
        n: HISTORY_LIMIT,
        by: '00000000-0000-4000-8000-000000000000',
        startedAt: at,
        at,
        closed: true,
        content: contentOf(g as unknown as IGame),
      };
      const weigh = (count: number) =>
        mongo.BSON.calculateObjectSize({ history: Array(count).fill(version) });
      return { one: weigh(1), full: weigh(HISTORY_LIMIT) };
    });
  const of = (key: 'one' | 'full') => ({
    average: sizes.length
      ? Math.round(sizes.reduce((sum, s) => sum + s[key], 0) / sizes.length)
      : 0,
    max: sizes.reduce((max, s) => Math.max(max, s[key]), 0),
  });
  return { games: sizes.length, version: of('one'), full: of('full') };
}

/** The whole audit over a database; reads every document once per collection. */
export async function auditData(connection: Connection): Promise<AuditReport> {
  const db = connection.db!;
  const names = (await db.listCollections().toArray())
    .map(c => c.name)
    .filter(n => !n.startsWith('system.'))
    .sort();
  const models = Object.values(connection.models);
  const byCollection = new Map(models.map(m => [m.collection.name, m]));
  const byName = new Map(models.map(m => [m.modelName, m]));

  const docs = new Map<string, Record<string, unknown>[]>();
  for (const name of names) {
    docs.set(name, await db.collection(name).find().toArray());
  }
  const idsOf = (collection: string) =>
    new Set((docs.get(collection) ?? []).map(d => idOf(d._id)));

  const report: AuditReport = {
    collections: {},
    withoutModel: names.filter(n => !byCollection.has(n)),
    brokenReferences: [],
    outsideEnum: [],
    duplicates: {},
    gameHistory: gameHistorySize(docs.get('games') ?? []),
    accounts: {
      playersWithoutUser: 0,
      usersWithoutPlayer: 0,
      usersWithoutSignIn: 0,
    },
  };

  for (const name of names) {
    const model = byCollection.get(name);
    const list = docs.get(name)!;
    const profile = profileDocuments(list);
    report.collections[name] = {
      ...profile,
      ...(model ? { model: model.modelName } : {}),
      unknownFields: model ? unknownFields(profile, model.schema) : [],
    };
    if (!model) continue;

    for (const { path, ref } of refPaths(model.schema)) {
      const target = byName.get(ref);
      if (!target) continue;
      const ids = idsOf(target.collection.name);
      const broken = list.filter(d =>
        valuesAt(d, path).some(v => !ids.has(idOf(v))),
      );
      if (broken.length) {
        report.brokenReferences.push({
          model: model.modelName,
          path,
          ref,
          missing: broken.length,
          examples: broken.slice(0, 10).map(d => idOf(d._id)),
        });
      }
    }
    for (const { path, values } of enumPaths(model.schema)) {
      const allowed = new Set(values);
      const outside = list.filter(d =>
        valuesAt(d, path).some(v => !allowed.has(String(v))),
      ).length;
      if (outside) {
        report.outsideEnum.push({
          model: model.modelName,
          path,
          documents: outside,
        });
      }
    }
  }

  const players = docs.get('players') ?? [];
  const users = docs.get('users') ?? [];
  report.duplicates = {
    'players.nickname': duplicateGroups(players.map(p => p.nickname)),
    'users.email': duplicateGroups(users.map(u => u.email)),
    'users.nickname': duplicateGroups(users.map(u => u.nickname)),
  };
  const linked = new Set(
    players
      .map(p => p.user)
      .filter(Boolean)
      .map(idOf),
  );
  report.accounts = {
    playersWithoutUser: players.filter(p => !p.user).length,
    usersWithoutPlayer: users.filter(u => !linked.has(idOf(u._id))).length,
    usersWithoutSignIn: users.filter(
      u => !(u.identities as unknown[] | undefined)?.length && !u.email,
    ).length,
  };
  return report;
}
