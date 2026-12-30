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
  toCheckOf,
  waitsFor,
} from './confirm-queue';

const game = (over: Partial<IGameDTO> = {}) =>
  ({
    status: 'draft',
    halfTimeAfter: 0,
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

describe('waitsFor: the games the signed-in person may confirm now (S10.142)', () => {
  it('my filled draft waits for my vote, a game on review for anybody who has not confirmed it', () => {
    expect(waitsFor(game({ createdBy: 'me' } as never), 'me')).toBe(true);
    expect(
      waitsFor(
        game({
          status: 'review',
          createdBy: 'ann',
          confirmations: [{ accountId: 'ann', at: 'x' }],
        } as never),
        'me',
      ),
    ).toBe(true);
  });

  it('not a draft of somebody else: its creator votes first', () => {
    expect(waitsFor(game({ createdBy: 'ann' } as never), 'me')).toBe(false);
  });

  it('not when the written final score differs from the table (S10.85)', () => {
    const mine = (finalScore: unknown) =>
      game({ createdBy: 'me', finalScore } as never);
    expect(waitsFor(mine([0, 0]), 'me')).toBe(true);
    expect(waitsFor(mine([null, null]), 'me')).toBe(true);
    expect(waitsFor(mine([1, 0]), 'me')).toBe(false);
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

  it('not when the checklist fails; a checker who changed the game may confirm it', () => {
    expect(waitsFor(game({ statistics: [] } as never), 'me')).toBe(false);
    const changed = game({
      status: 'review',
      confirmations: [{ accountId: 'ann', at: 'x' }],
      editors: ['ann', 'me'],
    } as never);
    expect(waitsFor(changed, 'me')).toBe(true);
  });
});

describe('isSaved and confirmedBy: the counts of All games and Confirmed by me', () => {
  it('a placeholder of the season is not saved; new, draft, review, published, skipped are', () => {
    for (const status of ['new', 'draft', 'review', 'published', 'skipped'])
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

  it('on review is a draft or a game on review, not a new, published or skipped game', () => {
    expect(isOnReview(game())).toBe(true);
    expect(isOnReview(game({ status: 'review' } as never))).toBe(true);
    for (const status of ['new', 'published', 'skipped'])
      expect(isOnReview(game({ status } as never)), status).toBe(false);
  });

  it('my pending: a draft or a review I created, whoever confirmed it', () => {
    expect(isMyPending(by('me'), 'me')).toBe(true);
    expect(isMyPending(by('me', { status: 'review' } as never), 'me')).toBe(
      true,
    );
    expect(isMyPending(by('ann'), 'me')).toBe(false);
    expect(isMyPending(by('me', { status: 'published' } as never), 'me')).toBe(
      false,
    );
    expect(isMyPending(by('me'), undefined)).toBe(false);
  });

  it('to confirm: a game of somebody else on review that I have not confirmed', () => {
    const review = { status: 'review' } as never;
    expect(isToConfirm(by('ann', review), 'me')).toBe(true);
    // Its creator has not sent it to review yet
    expect(isToConfirm(by('ann'), 'me')).toBe(false);
    expect(isToConfirm(by('me', review), 'me')).toBe(false);
    const confirmed = by('ann', {
      status: 'review',
      confirmations: [{ accountId: 'me', at: 'x' }],
    } as never);
    expect(isToConfirm(confirmed, 'me')).toBe(false);
    expect(isToConfirm(by('ann', review), undefined)).toBe(false);
  });

  it("a game of an unknown author is nobody's pending, on review it is to confirm", () => {
    expect(isMyPending(by(undefined), 'me')).toBe(false);
    expect(
      isToConfirm(by(undefined, { status: 'review' } as never), 'me'),
    ).toBe(true);
  });
});

describe('checklistOf: what the confirming person looks at', () => {
  it('an open item of the to-do list fails the checklist and the game waits (S10.99)', () => {
    const asked = game({
      todos: [{ id: 't', text: 'Who passed?', doneAt: null }],
    } as never);
    const item = checklistOf(asked).find(c => c.text.startsWith('Questions'))!;
    expect(item).toEqual({
      text: 'Questions and comments are closed: 1 question open',
      ok: false,
    });
    expect(waitsFor(asked, 'me')).toBe(false);
  });

  it('before S26/27 a game without an MVP passes: it is optional (S10.97)', () => {
    const noMvp = game({
      season: 2026,
      statistics: game().statistics.map(s => ({ ...s, isMVP: false })),
    } as never);
    expect(checklistOf(noMvp).every(c => c.ok)).toBe(true);
    expect(waitsFor(noMvp, 'me')).toBe(true);
  });

  it('from S26/27 an MVP is required (S10.157)', () => {
    const filled = (isMVP: boolean) =>
      game({
        season: 2027,
        halfTimeAfter: 0,
        statistics: game().statistics.map((s, i) => ({
          ...s,
          isMVP: isMVP && i === 0,
          halves: [{ position: 'GK' }, { position: 'GK' }],
        })),
      } as never);
    expect(waitsFor(filled(true), 'me')).toBe(true);
    expect(waitsFor(filled(false), 'me')).toBe(false);
    expect(toCheckOf(filled(false))).toMatchObject({ required: 1, total: 1 });
  });

  it('what is left is counted by the three sections', () => {
    const asked = game({
      season: 2026,
      teams: [{ id: 't1' }],
      todos: [
        { kind: 'question' },
        { kind: 'comment' },
        { kind: 'comment', doneAt: 'x' },
      ],
    } as never);
    expect(toCheckOf(asked)).toEqual({
      required: 2,
      questions: 1,
      comments: 1,
      total: 4,
    });
  });
});

describe('a friendly game (S10.228)', () => {
  const rows = (over = {}) => [
    { playerId: 'a', teamId: 't1', isCaptain: true, isMVP: true, ...over },
    { playerId: 'b', teamId: 't2', isCaptain: true },
  ];
  it('asks for no positions, goal order and half-time', () => {
    const friendly = game({
      kind: 'friendly',
      number: 20261231,
      season: 2027,
      createdBy: 'ann',
      statistics: rows(),
    } as never);
    expect(checklistOf(friendly).every(c => c.ok)).toBe(true);
    expect(
      checklistOf(friendly)
        .map(c => c.text)
        .join(),
    ).not.toMatch(/position|order|half/i);
    // Any one person publishes it, not its creator only
    expect(waitsFor(friendly, 'me')).toBe(true);
  });
});
