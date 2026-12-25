import { describe, expect, it } from 'vitest';
import { EnumGameStatus } from '@sfl/schemas';

import {
  asksCheckers,
  notificationsOf,
  type GameNews,
  type NewsGame,
} from './notifications.js';

const { Draft, Review, Published } = EnumGameStatus;

/** The game of Ann; the letters after the status are the people who voted. */
const game = (status: EnumGameStatus, ...voted: string[]): NewsGame => ({
  status,
  createdBy: 'ann',
  confirmations: voted.map(accountId => ({ accountId })),
});
const CHECKERS = ['ann', 'bob', 'cat'];
const sent = (news: GameNews) =>
  notificationsOf(news, CHECKERS).send.map(s => `${s.kind} → ${s.to}`);
const closed = (news: GameNews) => notificationsOf(news, CHECKERS).close;

describe('notificationsOf (GLOSSARY: Уведомление, S10.159)', () => {
  describe('Waiting for me', () => {
    it('a game sent to review waits for every checker but its creator', () => {
      const news: GameNews = {
        type: 'state',
        actor: 'ann',
        before: game(Draft),
        after: game(Review, 'ann'),
      };
      expect(asksCheckers(news)).toBe(true);
      expect(sent(news)).toEqual(['confirm → bob', 'confirm → cat']);
    });

    it('a game sent back with changes waits for its creator, not for the others', () => {
      const news: GameNews = {
        type: 'state',
        actor: 'bob',
        before: game(Draft),
        after: game(Review, 'bob'),
      };
      expect(asksCheckers(news)).toBe(false);
      expect(sent(news)).toEqual(['returned → ann']);
    });

    it('it ends for who voted, and for everybody when the game leaves the review', () => {
      expect(
        closed({
          type: 'state',
          actor: 'cat',
          before: game(Review, 'bob'),
          after: game(Review, 'bob', 'cat'),
        }),
      ).toEqual({ who: 'cat' });
      for (const after of [game(Published, 'ann', 'bob'), game(Draft)]) {
        expect(
          closed({
            type: 'state',
            actor: 'bob',
            before: game(Review, 'ann'),
            after,
          }),
        ).toEqual({ who: 'everybody' });
      }
      expect(
        closed({
          type: 'saved',
          actor: 'ann',
          before: game(Draft),
          after: game(Draft),
          changed: true,
        }),
      ).toBeNull();
    });
  });

  describe('Questions', () => {
    it('a new item goes to the creator of the game', () => {
      expect(sent({ type: 'item', actor: 'bob', game: game(Review) })).toEqual([
        'question → ann',
      ]);
    });

    it('a reply goes to the author of the item, his own reply to the creator', () => {
      const reply = (actor: string): GameNews => ({
        type: 'reply',
        actor,
        game: game(Review),
        itemBy: 'bob',
      });
      expect(sent(reply('ann'))).toEqual(['reply → bob']);
      expect(sent(reply('cat'))).toEqual(['reply → bob']);
      expect(sent(reply('bob'))).toEqual(['question → ann']);
    });

    it('an item closed by somebody else: its author is told', () => {
      expect(
        sent({
          type: 'closed',
          actor: 'cat',
          game: game(Review),
          itemBy: 'bob',
        }),
      ).toEqual(['closed → bob']);
    });
  });

  describe('Changes', () => {
    const saved = (
      actor: string,
      before: NewsGame,
      after: NewsGame,
      changed = true,
    ): GameNews => ({ type: 'saved', actor, before, after, changed });

    it('the creator is told that another person changed the game, once', () => {
      // His vote is taken back too: one event, one notification
      expect(sent(saved('bob', game(Review, 'ann'), game(Draft)))).toEqual([
        'changed → ann',
      ]);
      expect(sent(saved('bob', game(Draft), game(Draft)))).toEqual([
        'changed → ann',
      ]);
    });

    it('who voted is told that the game changed and the vote is gone', () => {
      expect(sent(saved('ann', game(Review, 'bob'), game(Draft)))).toEqual([
        'vote-lost → bob',
      ]);
      expect(sent(saved('cat', game(Review, 'bob'), game(Draft)))).toEqual([
        'changed → ann',
        'vote-lost → bob',
      ]);
    });

    it('a save without changes tells only of the votes it took', () => {
      expect(sent(saved('bob', game(Draft), game(Draft), false))).toEqual([]);
      expect(
        sent(saved('bob', game(Review, 'ann'), game(Draft), false)),
      ).toEqual(['vote-lost → ann']);
    });
  });

  describe('Published', () => {
    it('the publication: the creator and who voted', () => {
      expect(
        sent({
          type: 'state',
          actor: 'cat',
          before: game(Review, 'ann', 'bob'),
          after: game(Published, 'ann', 'bob', 'cat'),
        }),
      ).toEqual(['published → ann', 'published → bob']);
    });

    it('the publication revoked: the creator and who voted', () => {
      expect(
        sent({
          type: 'state',
          actor: 'cat',
          before: game(Published, 'ann', 'bob'),
          after: game(Draft),
        }),
      ).toEqual(['revoked → ann', 'revoked → bob']);
    });

    it('a vote taken back from a published game: revoked, and it waits for a checker again', () => {
      expect(
        sent({
          type: 'state',
          actor: 'bob',
          before: game(Published, 'ann', 'bob'),
          after: game(Review, 'ann'),
        }),
      ).toEqual(['confirm → cat', 'revoked → ann']);
    });
  });

  it('nobody is told of his own action', () => {
    const own: GameNews[] = [
      { type: 'item', actor: 'ann', game: game(Draft) },
      { type: 'reply', actor: 'ann', game: game(Draft), itemBy: 'ann' },
      { type: 'closed', actor: 'bob', game: game(Draft), itemBy: 'bob' },
      {
        type: 'saved',
        actor: 'ann',
        before: game(Review, 'ann'),
        after: game(Review, 'ann'),
        changed: true,
      },
      {
        type: 'state',
        actor: 'ann',
        before: game(Published, 'ann'),
        after: game(Draft),
      },
    ];
    for (const news of own) expect(sent(news)).toEqual([]);
  });

  it('a game saved before `createdBy` belongs to its first editor; one without editors to nobody', () => {
    expect(
      sent({
        type: 'item',
        actor: 'bob',
        game: { status: Draft, editors: ['cat', 'bob'] },
      }),
    ).toEqual(['question → cat']);
    expect(
      sent({ type: 'item', actor: 'bob', game: { status: Draft } }),
    ).toEqual([]);
  });
});
