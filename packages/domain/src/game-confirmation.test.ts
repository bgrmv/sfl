import { describe, expect, it } from 'vitest';
import { EnumGameStatus } from '@sfl/schemas';

import {
  creatorAfterSave,
  afterUnconfirm,
  afterEdit,
  confirmationRefusal,
  gameAuthor,
  returnedAfterEdit,
  sendsBack,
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
    expect(statusAfterConfirmation(draft(), 'ann')).toBe(EnumGameStatus.Review);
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
      expect(confirmationRefusal({ ...draft(), status }, 'ann')).toBe('status');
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

describe('afterEdit (S10.142, S13.6)', () => {
  it('the creator changes the game on review: his vote stays, the checkers go', () => {
    expect(afterEdit(review(['ann', 'bob']), 'ann')).toEqual({
      status: EnumGameStatus.Review,
      confirmations: [{ accountId: 'ann' }],
    });
  });

  it('another person changes it: no vote is for the new version, it is a draft', () => {
    expect(afterEdit(review(['ann', 'bob']), 'bob')).toEqual({
      status: EnumGameStatus.Draft,
      confirmations: [],
    });
  });

  it('who changed the game does not publish it before the creator has seen the change', () => {
    const changed = { ...review(), ...afterEdit(review(), 'bob') };
    expect(confirmationRefusal(changed, 'bob')).toBe('author-first');

    const seen = { ...changed, ...review(['ann']) };
    expect(confirmationRefusal(seen, 'bob')).toBeNull();
    expect(statusAfterConfirmation(seen, 'bob')).toBe(EnumGameStatus.Published);
  });

  it('a game without any record of its creator keeps no vote of another person', () => {
    const g = {
      status: EnumGameStatus.Review,
      confirmations: [{ accountId: 'ann' }],
    };
    expect(afterEdit(g, 'bob').confirmations).toEqual([]);
  });

  it('a draft keeps nothing, a skipped week its status', () => {
    expect(afterEdit(draft(['bob']), 'ann')).toEqual({
      status: EnumGameStatus.Draft,
      confirmations: [],
    });
    expect(
      afterEdit({ ...draft(), status: EnumGameStatus.Skipped }, 'bob').status,
    ).toBe(EnumGameStatus.Skipped);
  });
});

describe('a checker sends his own change back to the author (S10.158)', () => {
  const returned = {
    ...draft(),
    editors: ['ann', 'bob'],
    returnedBy: returnedAfterEdit(review(), 'bob'),
  };

  it('the last who changed the returned draft votes before its creator', () => {
    expect(returned.returnedBy).toBe('bob');
    expect(confirmationRefusal(returned, 'bob')).toBeNull();
    expect(sendsBack(returned, 'bob')).toBe(true);
    expect(confirmationRefusal(returned, 'cat')).toBe('author-first');
  });

  it('his vote alone does not publish: the creator sees the change and publishes', () => {
    expect(statusAfterConfirmation(returned, 'bob')).toBe(
      EnumGameStatus.Review,
    );
    const sent = { ...review(['bob']), returnedBy: 'bob' };
    expect(confirmationRefusal(sent, 'bob')).toBe('twice');
    expect(confirmationRefusal(sent, 'ann')).toBeNull();
    expect(statusAfterConfirmation(sent, 'ann')).toBe(EnumGameStatus.Published);
  });

  it('another checker who changes the returned draft takes the right over', () => {
    expect(returnedAfterEdit(returned, 'cat')).toBe('cat');
  });

  it('the creator who changes it is the first to vote again', () => {
    expect(returnedAfterEdit(returned, 'ann')).toBeNull();
  });

  it('a draft that was never on review stays with its creator', () => {
    expect(returnedAfterEdit(draft(), 'bob')).toBeNull();
    expect(confirmationRefusal({ ...draft(), returnedBy: null }, 'bob')).toBe(
      'author-first',
    );
  });

  it('a new change after the vote takes the vote back', () => {
    const sent = { ...review(['bob']), returnedBy: 'bob' };
    expect(afterEdit(sent, 'bob')).toEqual({
      status: EnumGameStatus.Draft,
      confirmations: [],
    });
    expect(afterEdit(sent, 'ann').confirmations).toEqual([]);
  });

  it('the vote of the creator and a vote on review are not a return', () => {
    expect(sendsBack(draft(), 'ann')).toBe(false);
    expect(sendsBack(review(), 'bob')).toBe(false);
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

describe('the creator of a game that began as a note (S10.40)', () => {
  it('is who fills the statistics, not who pasted the note', () => {
    expect(creatorAfterSave({ statistics: 0 }, 2, 'bob')).toBe('bob');
  });

  it('stays once the game has statistics, and while it has none', () => {
    expect(creatorAfterSave({ statistics: 2 }, 4, 'bob')).toBeUndefined();
    expect(creatorAfterSave({ statistics: 0 }, 0, 'bob')).toBeUndefined();
  });
});
