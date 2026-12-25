import { Schema, Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import {
  duplicateGroups,
  gameHistorySize,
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
  it('weighs the history of the games: a full one of a big game stays under 1 MB (S10.158)', () => {
    const id = (n: number) => `64b7f0f0f0f0f0f0f0f0${1000 + n}`;
    const half = { position: 'DEF', positionDetail: 'DS' };
    const game = {
      number: 1,
      season: 2027,
      playedAt: new Date(),
      status: 'draft',
      description: 'x'.repeat(5000),
      teams: [
        { id: id(1), color: 'YELLOW' },
        { id: id(2), color: 'RED' },
      ],
      // Nobody plays so: every player of 30 with every number, and 40 goals
      statistics: Array.from({ length: 30 }, (_, i) => ({
        playerId: id(i),
        teamId: id(1),
        goalsByFoot: 1,
        goalsByHead: 1,
        goalsByPenalty: 1,
        goalsByOwn: 1,
        assists: 1,
        isMVP: true,
        mvpPlace: 1,
        isDual: true,
        isCaptain: true,
        injuredInHalf: 2,
        halves: [half, half],
      })),
      events: Array.from({ length: 40 }, (_, i) => ({
        n: i + 1,
        kind: 'goal',
        teamId: id(1),
        authorId: id(1),
        assistIds: [id(2), id(3), id(4)],
      })),
    };
    const size = gameHistorySize([game, {}]);
    expect(size.games).toBe(1);
    expect(size.full.max).toBeGreaterThan(size.version.max * 40);
    expect(size.full.max).toBeLessThan(1024 * 1024);
  });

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
