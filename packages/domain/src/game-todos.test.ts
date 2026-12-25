import { describe, expect, it } from 'vitest';

import { confirmationRefusal } from './game-confirmation.js';
import {
  openTodos,
  openTodosAbout,
  todoAnswered,
  todoClosing,
} from './game-todos.js';

describe('openTodos (GLOSSARY: Чек-лист игры)', () => {
  it('counts the items nobody has closed', () => {
    expect(
      openTodos([{ doneAt: null }, { doneAt: '2026-12-18T10:00:00Z' }, {}]),
    ).toBe(2);
  });

  it('a game without a list has nothing open', () => {
    expect(openTodos(undefined)).toBe(0);
    expect(openTodos([])).toBe(0);
  });
});

describe('confirmationRefusal with a to-do list (S10.99)', () => {
  it('an open item stops the confirmation', () => {
    expect(
      confirmationRefusal(
        { confirmations: [], editors: ['cat'], todos: [{ doneAt: null }] },
        'cat',
      ),
    ).toBe('todos');
  });

  it('the closed items let the game be confirmed', () => {
    expect(
      confirmationRefusal(
        {
          confirmations: [],
          editors: ['cat'],
          todos: [{ doneAt: '2026-12-18T10:00:00Z' }],
        },
        'cat',
      ),
    ).toBeNull();
  });

  it('confirming twice is said first: the person already did it', () => {
    expect(
      confirmationRefusal(
        { confirmations: [{ accountId: 'cat' }], todos: [{}] },
        'cat',
      ),
    ).toBe('twice');
  });
});

describe('todoClosing: who closes an item or opens it again (S10.157)', () => {
  const item = { createdBy: 'mod' };

  it('its author does, without a reason', () => {
    expect(todoClosing(item, 'mod', false)).toBe('own');
    expect(todoClosing(item, 'mod', true)).toBe('own');
  });

  it('nobody else does, the creator of the game neither', () => {
    expect(todoClosing(item, 'cat', false)).toBe('no');
  });

  it('the admin does it for somebody else, only with a reason', () => {
    expect(todoClosing(item, 'boss', true)).toBe('with-reason');
  });
});

describe('todoAnswered: the item waits for its author (S10.157)', () => {
  const by = (...ids: string[]) => ids.map(createdBy => ({ createdBy }));

  it('the last word belongs to somebody else', () => {
    expect(todoAnswered({ createdBy: 'mod', replies: by('mod', 'cat') })).toBe(
      true,
    );
  });

  it('not without replies, nor when the author answered last', () => {
    expect(todoAnswered({ createdBy: 'mod' })).toBe(false);
    expect(todoAnswered({ createdBy: 'mod', replies: by('cat', 'mod') })).toBe(
      false,
    );
  });

  it('a closed item waits for nobody', () => {
    expect(
      todoAnswered({
        createdBy: 'mod',
        doneAt: '2026-12-25T10:00:00Z',
        replies: by('cat'),
      }),
    ).toBe(false);
  });
});

describe('openTodosAbout: the items of a player or of a goal (S10.100)', () => {
  const done = '2026-12-25T10:00:00Z';
  const list = [
    { id: 'a', playerId: 'kaspars' },
    { id: 'b', playerId: 'kaspars', doneAt: done },
    { id: 'c', goal: 2 },
    { id: 'd' },
  ];
  const ids = (found: { id: string }[]) => found.map(t => t.id);

  it('finds the open items of the player, the closed ones do not count', () => {
    expect(ids(openTodosAbout(list, { playerId: 'kaspars' }))).toEqual(['a']);
    expect(openTodosAbout(list, { playerId: 'ivo' })).toEqual([]);
  });

  it('finds the open items of the goal by its number in the order', () => {
    expect(ids(openTodosAbout(list, { goal: 2 }))).toEqual(['c']);
    expect(openTodosAbout(list, { goal: 1 })).toEqual([]);
  });

  it('a game without a list has none', () => {
    expect(openTodosAbout(undefined, { goal: 1 })).toEqual([]);
  });
});
