import { describe, expect, it } from 'vitest';
import { EnumGameStatus } from '@sfl/schemas';

import {
  afterUnconfirm,
  confirmationRefusal,
  confirmationsAfterEdit,
  gameAuthor,
  statusAfterConfirmation,
} from './game-confirmation.js';

const draft = (confirmed: string[] = [], createdBy = 'ann') => ({
  status: EnumGameStatus.Draft,
  createdBy,
  confirmations: confirmed.map(accountId => ({ accountId })),
});
const review = (confirmed: string[] = ['ann'], createdBy = 'ann') => ({
  ...draft(confirmed, createdBy),
  status: EnumGameStatus.Review,
});

describe('confirmationRefusal (GLOSSARY: confirmation, S10.142)', () => {
  it('the creator votes first and sends the draft to review', () => {
    expect(confirmationRefusal(draft(), 'ann')).toBeNull();
    expect(statusAfterConfirmation(draft(), 'ann')).toBe(
      EnumGameStatus.Review,
    );
  });

  it('another person does not confirm a draft before the creator', () => {
    expect(confirmationRefusal(draft(), 'bob')).toBe('author-first');
  });

  it('anybody else confirms a game on review, the ones who changed it too', () => {
    const g = { ...review(), editors: ['ann', 'bob'] };
    expect(confirmationRefusal(g, 'bob')).toBeNull();
    expect(statusAfterConfirmation(g, 'bob')).toBe(EnumGameStatus.Published);
  });

  it('nobody confirms twice', () => {
    expect(confirmationRefusal(review(), 'ann')).toBe('twice');
  });

  it('an open item of the to-do list stops every vote', () => {
    const g = { ...draft(), todos: [{ doneAt: null }] };
    expect(confirmationRefusal(g, 'ann')).toBe('todos');
  });

  it('a new, published or skipped game takes no votes', () => {
    for (const status of [
      EnumGameStatus.New,
      EnumGameStatus.Published,
      EnumGameStatus.Skipped,
    ]) {
      expect(confirmationRefusal({ ...draft(), status }, 'ann')).toBe(
        'status',
      );
    }
  });

  it('the creator is the first who saved a game older than the field', () => {
    expect(gameAuthor({ editors: ['cat', 'ann'] })).toBe('cat');
    expect(
      confirmationRefusal(
        { status: EnumGameStatus.Draft, editors: ['cat'] },
        'ann',
      ),
    ).toBe('author-first');
  });

  it('a game without any record of its creator asks only for two people', () => {
    const g = { status: EnumGameStatus.Draft, confirmations: [] };
    expect(confirmationRefusal(g, 'bob')).toBeNull();
    expect(
      statusAfterConfirmation({ confirmations: [{ accountId: 'ann' }] }, 'bob'),
    ).toBe(EnumGameStatus.Published);
  });

  it('two checkers without the creator do not publish', () => {
    // An old draft confirmed by a checker before the creator came first
    expect(statusAfterConfirmation(review(['bob']), 'cat')).toBe(
      EnumGameStatus.Review,
    );
  });
});

describe('confirmationsAfterEdit (S10.142)', () => {
  it('a change on review keeps the creator vote and drops the checkers', () => {
    expect(confirmationsAfterEdit(review(['ann', 'bob']))).toEqual([
      { accountId: 'ann' },
    ]);
  });

  it('a draft keeps nothing', () => {
    expect(confirmationsAfterEdit(draft(['bob']))).toEqual([]);
  });
});

describe('afterUnconfirm (S10.142)', () => {
  it('the creator takes the game back to a draft without votes', () => {
    expect(afterUnconfirm(review(['ann', 'bob']), 'ann')).toEqual({
      status: EnumGameStatus.Draft,
      confirmations: [],
    });
  });

  it('a checker leaves the game on review, a published one goes back there', () => {
    const g = {
      ...review(['ann', 'bob']),
      status: EnumGameStatus.Published,
    };
    expect(afterUnconfirm(g, 'bob')).toEqual({
      status: EnumGameStatus.Review,
      confirmations: [{ accountId: 'ann' }],
    });
  });

  it('without the creator vote the game waits as a draft', () => {
    expect(afterUnconfirm(review(['bob', 'cat']), 'cat')).toEqual({
      status: EnumGameStatus.Draft,
      confirmations: [{ accountId: 'bob' }],
    });
  });
});
