import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Schema } from 'mongoose';
import { describe, expect, it } from 'vitest';

import { USER_REFERENCES } from './merge-users';

// S8.22: a new field with the id of a user that mergeUsers does not know would
// be lost silently on a merge. This test finds such fields in every schema.

const SRC = join(__dirname, '../..');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')
      ? [path]
      : [];
  });

/** Names of fields that hold the id of a person, by the conventions of the code. */
const LOOKS_LIKE_USER =
  /^(user|users|account|author|owner|actor|editor|editors|moderator|reviewer)(Id|Ids)?$|By$/i;

interface FoundPath {
  path: string;
  instance: string;
  reason: string;
}

const walk = (schema: Schema, prefix = ''): FoundPath[] => {
  const found: FoundPath[] = [];
  schema.eachPath((path, type: any) => {
    const full = prefix + path;
    if (type.schema) {
      found.push(...walk(type.schema, `${full}.`));
      return;
    }
    const caster = type.caster ?? type.embeddedSchemaType;
    const ref = type.options?.ref ?? caster?.options?.ref;
    const uuid = type.instance === 'UUID' || caster?.instance === 'UUID';
    const last = full.split('.').pop();
    const reason =
      ref === 'User'
        ? 'ref User'
        : uuid && last !== '_id'
          ? 'UUID'
          : LOOKS_LIKE_USER.test(last)
            ? 'name'
            : '';
    found.push({ path: full, instance: type.instance, reason });
  });
  return found;
};

const loadSchemas = async () => {
  const files = sourceFiles(SRC).filter(f => f.endsWith('.schema.ts'));
  const schemas = new Map<string, Schema>();
  for (const file of files) {
    const module = await import(file);
    for (const [name, value] of Object.entries(module)) {
      if (value instanceof Schema && name.endsWith('Schema')) {
        schemas.set(name.slice(0, -'Schema'.length), value);
      }
    }
  }
  return schemas;
};

const known = (model: string, path: string) =>
  USER_REFERENCES.some(r => r.model === model && r.path === path);

describe('mergeUsers knows every reference to a user (S8.22)', () => {
  it('every schema is in a *.schema.ts file, so the walk below sees it', () => {
    const elsewhere = sourceFiles(SRC)
      .filter(f => !f.endsWith('.schema.ts'))
      .filter(f =>
        /SchemaFactory\.createForClass|new (mongoose\.)?Schema\(/.test(
          readFileSync(f, 'utf8'),
        ),
      )
      .map(f => relative(SRC, f));
    expect(elsewhere).toEqual([]);
  });

  it('a field that looks like the id of a user is in USER_REFERENCES', async () => {
    const missing: string[] = [];
    for (const [model, schema] of await loadSchemas()) {
      if (model === 'User' || model === 'Identity') continue; // the user itself
      for (const p of walk(schema)) {
        if (p.reason && !known(model, p.path)) {
          missing.push(`${model}.${p.path} (${p.reason})`);
        }
      }
    }
    // Add the field to USER_REFERENCES in merge-users.ts and a case to merge-users.test
    expect(missing).toEqual([]);
  });

  it('every entry of USER_REFERENCES is a field of a schema', async () => {
    const schemas = await loadSchemas();
    const stale = USER_REFERENCES.filter(ref => {
      const schema = schemas.get(ref.model);
      if (!schema) return true;
      const paths = walk(schema);
      if (ref.mixed) {
        // Inside a field of type Object: the field itself must exist and be Mixed
        const parent = ref.path.split('.')[0];
        return !paths.some(p => p.path === parent && p.instance === 'Mixed');
      }
      return !paths.some(p => p.path === ref.path && p.reason);
    }).map(ref => `${ref.model}.${ref.path}`);
    expect(stale).toEqual([]);
  });

  it('a new field named like a user id is caught', () => {
    const schema = new Schema({
      authorId: String,
      notes: [{ reviewedBy: String }],
      owner: { type: Schema.Types.UUID },
      title: String,
    });
    expect(
      walk(schema)
        .filter(p => p.reason)
        .map(p => p.path)
        .sort(),
    ).toEqual(['authorId', 'notes.reviewedBy', 'owner']);
  });
});
