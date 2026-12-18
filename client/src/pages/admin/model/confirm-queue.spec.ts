import { describe, expect, it } from 'vitest';
import type { IGameDTO } from '@entities/game';
import {
  authorOf,
  confirmedBy,
  isMyPending,
  isOnReview,
  isSaved,
  isToConfirm,
  checklistOf,
  waitsFor,
} from './confirm-queue';

const game = (over: Partial<IGameDTO> = {}) =>
  ({
    status: 'draft',
    teams: [{ id: 't1' }, { id: 't2' }],
    statistics: [
      {
        playerId: 'a',
        teamId: 't1',
        isCaptain: true,
        position: 'GK',
        isMVP: true,
      },
      {
        playerId: 'b',
        teamId: 't2',
        isCaptain: true,
        position: 'DEF',
        isMVP: false,
      },
    ],
    confirmations: [],
    ...over,
  }) as unknown as IGameDTO;

describe('waitsFor: the drafts the signed-in person may confirm now', () => {
  it('a filled draft waits for anybody who has not confirmed it', () => {
    expect(waitsFor(game(), 'me')).toBe(true);
  });

  it('not when I confirmed it, nor a new or published game, nor without a person', () => {
    const mine = game({
      confirmations: [{ accountId: 'me', at: 'x' }],
    } as never);
    expect(waitsFor(mine, 'me')).toBe(false);
    expect(waitsFor(game({ status: 'new' } as never), 'me')).toBe(false);
    expect(waitsFor(game({ status: 'published' } as never), 'me')).toBe(false);
    expect(waitsFor(game(), undefined)).toBe(false);
  });

  it('not when the checklist fails, nor when I am the second of two who filled it', () => {
    expect(waitsFor(game({ statistics: [] } as never), 'me')).toBe(false);
    const filled = game({
      confirmations: [{ accountId: 'ann', at: 'x' }],
      editors: ['ann', 'me'],
    } as never);
    expect(waitsFor(filled, 'me')).toBe(false);
  });
});

describe('isSaved and confirmedBy: the counts of All games and Confirmed by me', () => {
  it('a placeholder of the season is not saved; new, draft, published, skipped are', () => {
    for (const status of ['new', 'draft', 'published', 'skipped'])
      expect(isSaved(game({ status } as never)), status).toBe(true);
    expect(isSaved(game({ status: 'furture' } as never))).toBe(false);
  });

  it('my confirmation on a draft or a published game; not on a new one, not of others', () => {
    const mine = { confirmations: [{ accountId: 'me', at: 'x' }] };
    expect(confirmedBy(game(mine as never), 'me')).toBe(true);
    expect(
      confirmedBy(game({ ...mine, status: 'published' } as never), 'me'),
    ).toBe(true);
    expect(confirmedBy(game({ ...mine, status: 'new' } as never), 'me')).toBe(
      false,
    );
    expect(confirmedBy(game(mine as never), 'ann')).toBe(false);
    expect(confirmedBy(game(mine as never), undefined)).toBe(false);
  });
});

describe('Games on review: all, my pending, to confirm', () => {
  const by = (createdBy: string | undefined, over: Partial<IGameDTO> = {}) =>
    game({ createdBy, ...over } as never);

  it('the author is createdBy, for an old game the first editor', () => {
    expect(authorOf(by('ann'))).toBe('ann');
    expect(authorOf(by(undefined, { editors: ['bob', 'ann'] } as never))).toBe(
      'bob',
    );
    expect(authorOf(by(undefined))).toBeUndefined();
  });

  it('on review is a draft, not a new, published or skipped game', () => {
    expect(isOnReview(game())).toBe(true);
    for (const status of ['new', 'published', 'skipped'])
      expect(isOnReview(game({ status } as never)), status).toBe(false);
  });

  it('my pending: a draft I created, whoever confirmed it', () => {
    expect(isMyPending(by('me'), 'me')).toBe(true);
    expect(isMyPending(by('ann'), 'me')).toBe(false);
    expect(isMyPending(by('me', { status: 'published' } as never), 'me')).toBe(
      false,
    );
    expect(isMyPending(by('me'), undefined)).toBe(false);
  });

  it('to confirm: a draft of somebody else that I have not confirmed', () => {
    expect(isToConfirm(by('ann'), 'me')).toBe(true);
    expect(isToConfirm(by('me'), 'me')).toBe(false);
    const confirmed = by('ann', {
      confirmations: [{ accountId: 'me', at: 'x' }],
    } as never);
    expect(isToConfirm(confirmed, 'me')).toBe(false);
    expect(isToConfirm(by('ann'), undefined)).toBe(false);
  });

  it("a game of an unknown author is nobody's pending, it is to confirm", () => {
    expect(isMyPending(by(undefined), 'me')).toBe(false);
    expect(isToConfirm(by(undefined), 'me')).toBe(true);
  });
});

describe('checklistOf: what the confirming person looks at', () => {
  it('an open item of the to-do list fails the checklist and the game waits (S10.99)', () => {
    const asked = game({
      todos: [{ id: 't', text: 'Who passed?', doneAt: null }],
    } as never);
    const item = checklistOf(asked).find(c => c.text.startsWith('The to-do'))!;
    expect(item).toEqual({
      text: 'The to-do list is done: 1 open',
      ok: false,
    });
    expect(waitsFor(asked, 'me')).toBe(false);
  });

  it('a game without an MVP passes: MVP is optional (S10.97)', () => {
    const noMvp = game({
      statistics: game().statistics.map(s => ({ ...s, isMVP: false })),
    } as never);
    expect(checklistOf(noMvp).every(c => c.ok)).toBe(true);
    expect(waitsFor(noMvp, 'me')).toBe(true);
  });
});
