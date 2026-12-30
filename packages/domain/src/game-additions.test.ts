import { EnumGameStatus } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';

import { onlyAdditionsChanged } from './game-additions.js';
import { afterEdit, returnedAfterEdit } from './game-confirmation.js';
import { versionContent, type GameToRemember } from './game-history.js';

const game = (over: Partial<GameToRemember> = {}) =>
  versionContent({
    number: 4,
    season: 2027,
    playedAt: '2026-12-26T00:00:00.000Z',
    status: 'review',
    teams: [
      { id: 'y', color: 'YELLOW' },
      { id: 'r', color: 'RED' },
    ],
    statistics: [
      { playerId: 'ann', teamId: 'y', isCaptain: true, goalsByFoot: 1 },
      { playerId: 'cat', teamId: 'y' },
      { playerId: 'bob', teamId: 'r', isCaptain: true },
    ],
    events: [{ kind: 'goal', teamId: 'y', authorId: 'ann' }],
    halfTimeAfter: 1,
    marks: { description: 'a' },
    ...over,
  });
const rows = [
  { playerId: 'ann', teamId: 'y', isCaptain: true, goalsByFoot: 1 },
  { playerId: 'cat', teamId: 'y' },
  { playerId: 'bob', teamId: 'r', isCaptain: true },
];

describe('onlyAdditionsChanged (GLOSSARY: additions of a game, S10.226)', () => {
  it.each([
    'description',
    'storyAuthorId',
    'fanIds',
    'kornatovskyLink',
    'kornatovskyNote',
    'staffNote',
  ])('%s is an addition', field => {
    expect(
      onlyAdditionsChanged(game(), game({ marks: { [field]: 'b' } })),
    ).toBe(true);
  });

  it('a save that changed nothing takes no votes back', () => {
    expect(onlyAdditionsChanged(game(), game())).toBe(true);
  });

  it.each<[string, Partial<GameToRemember>]>([
    ['the date', { playedAt: '2026-12-19T00:00:00.000Z' }],
    ['the week without a game', { status: 'skipped' }],
    ['the colours', { teams: [{ id: 'y', color: 'RED' }, { id: 'r' }] }],
    ['a player', { statistics: rows.slice(0, 2) }],
    [
      'a goal',
      { statistics: [{ ...rows[0], goalsByFoot: 2 }, ...rows.slice(1)] },
    ],
    [
      'an assist',
      { statistics: [rows[0], { ...rows[1], assists: 1 }, rows[2]] },
    ],
    ['an MVP', { statistics: [{ ...rows[0], isMVP: true }, ...rows.slice(1)] }],
    ['the order of the picks', { statistics: [rows[1], rows[0], rows[2]] }],
    [
      'the author of a goal',
      { events: [{ kind: 'goal', teamId: 'y', authorId: 'cat' }] },
    ],
    ['the half-time', { halfTimeAfter: 0 }],
    [
      'the written final score',
      { marks: { description: 'a', finalScore: 'x' } },
    ],
    [
      'a field nobody named an addition',
      { marks: { description: 'a', next: 'x' } },
    ],
  ])('%s needs the confirmations', (_, over) => {
    expect(onlyAdditionsChanged(game(), game(over))).toBe(false);
  });

  it('an addition together with a goal needs them too', () => {
    const both = game({ marks: { description: 'b' }, halfTimeAfter: 0 });
    expect(onlyAdditionsChanged(game(), both)).toBe(false);
  });
});

describe('the votes after an addition (S10.226)', () => {
  const review = {
    status: EnumGameStatus.Review,
    createdBy: 'ann',
    confirmations: [{ accountId: 'ann' }],
  };

  it('a checker who adds a story leaves the game on review with its votes', () => {
    expect(afterEdit(review, 'bob', true)).toEqual({
      status: EnumGameStatus.Review,
      confirmations: [{ accountId: 'ann' }],
    });
    expect(returnedAfterEdit(review, 'bob', true)).toBeNull();
  });

  it('a returned game stays with the checker who returned it', () => {
    const returned = {
      ...review,
      status: EnumGameStatus.Draft,
      returnedBy: 'bob',
    };
    expect(returnedAfterEdit(returned, 'ann', true)).toBe('bob');
  });
});
