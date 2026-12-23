import { describe, expect, it } from 'vitest';

import { confirmationRefusal } from './game-confirmation.js';
import { openTodos } from './game-todos.js';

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
