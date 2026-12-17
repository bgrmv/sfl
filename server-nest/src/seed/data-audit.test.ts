import { Schema, Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import {
  duplicateGroups,
  enumPaths,
  profileDocuments,
  refPaths,
  schemaPaths,
  unknownFields,
  valuesAt,
} from './data-audit';

const stat = new Schema({
  playerId: { type: Types.ObjectId, ref: 'Player' },
  goals: Number,
});
const game = new Schema({
  number: Number,
  status: { type: String, enum: ['draft', 'published'] },
  teamId: { type: Types.ObjectId, ref: 'Team' },
  stats: [stat],
  lock: { type: Object },
});

describe('data audit (S4.4): pure parts', () => {
  it('profiles the fields of documents: share and types, nested paths and arrays', () => {
    const p = profileDocuments([
      { _id: 1, number: 5, stats: [{ goals: 1 }] },
      { _id: 2, number: '6', extra: null },
    ]);
    expect(p.count).toBe(2);
    expect(p.fields.number).toEqual({
      share: 1,
      types: { number: 1, string: 1 },
    });
    expect(p.fields.extra).toEqual({ share: 0.5, types: { null: 1 } });
    expect(p.fields['stats.goals'].types).toEqual({ number: 1 });
    expect(p.fields.stats.types).toEqual({ array: 1 });
  });

  it('knows the paths of a schema, with subdocuments of arrays', () => {
    const paths = schemaPaths(game);
    expect(paths).toContain('stats.playerId');
    expect(paths).toContain('status');
  });

  it('finds fields in the data the schema does not know; inside Object fields nothing is reported', () => {
    const p = profileDocuments([
      {
        number: 1,
        userId: 'x',
        stats: [{ goals: 1, assist: 2 }],
        lock: { a: 1 },
      },
    ]);
    expect(unknownFields(p, game)).toEqual(['stats.assist', 'userId']);
  });

  it('lists the references and the enums of a schema', () => {
    expect(refPaths(game)).toEqual([
      { path: 'teamId', ref: 'Team' },
      { path: 'stats.playerId', ref: 'Player' },
    ]);
    expect(enumPaths(game)).toEqual([
      { path: 'status', values: ['draft', 'published'] },
    ]);
  });

  it('reads the values at a path through arrays', () => {
    const doc = { stats: [{ playerId: 'a' }, { playerId: 'b' }, {}] };
    expect(valuesAt(doc, 'stats.playerId')).toEqual(['a', 'b']);
    expect(valuesAt({ teamId: null }, 'teamId')).toEqual([]);
  });

  it('groups duplicates case and spaces aside, and gives only the sizes', () => {
    expect(duplicateGroups(['Pike', 'pike ', 'Falcon', null, ''])).toEqual({
      groups: 1,
      documents: 2,
    });
  });
});
