import { EnumGameStatus, type NotificationKind } from '@sfl/schemas';

import { gameAuthor, type GameToConfirm } from './game-confirmation.js';

/**
 * Who is told of what (GLOSSARY: Уведомление, S10.159): one event of a game in, the people with
 * the kind of their notification out. Nobody is told of his own action.
 */

/** The game around the event, as far as the rules read it. */
export type NewsGame = Pick<
  GameToConfirm,
  'status' | 'createdBy' | 'editors' | 'confirmations'
>;

export type GameNews =
  /** The content was saved; `changed` is false when the save changed nothing in it. */
  | {
      type: 'saved';
      actor: string;
      before: NewsGame;
      after: NewsGame;
      changed: boolean;
    }
  /** A vote, a vote taken back or a revoke. */
  | { type: 'state'; actor: string; before: NewsGame; after: NewsGame }
  /** The to-do list: a new item, a reply under one, one closed. */
  | { type: 'item'; actor: string; game: NewsGame }
  | {
      type: 'reply' | 'closed';
      actor: string;
      game: NewsGame;
      /** The author of the item. */
      itemBy: string;
    };

export interface Notice {
  to: string;
  kind: NotificationKind;
}

export interface Notices {
  send: Notice[];
  /** Whose notifications of the folder Waiting for me about this game end; `null`: nobody's. */
  close: { who: string } | null;
}

/** `close.who` when the game waits for nobody any more. */
export const EVERYBODY = 'everybody';

const voters = (game: NewsGame): string[] =>
  (game.confirmations ?? []).flatMap(c => (c.accountId ? [c.accountId] : []));

/**
 * The game begins to wait for the checkers: it came to review with the vote of its creator.
 * Sent back by a checker, it waits only for the creator.
 */
export function asksCheckers(news: GameNews): boolean {
  if (news.type !== 'state') return false;
  const { before, after } = news;
  const author = gameAuthor(after);
  return (
    after.status === EnumGameStatus.Review &&
    before.status !== EnumGameStatus.Review &&
    (author === undefined || voters(after).includes(author))
  );
}

/** `checkers`: who may confirm games; read only when `asksCheckers`. */
export function notificationsOf(
  news: GameNews,
  checkers: readonly string[] = [],
): Notices {
  const send: Notice[] = [];
  /** A person gets one notification of a kind, and none of his own action. */
  const tell = (
    kind: NotificationKind,
    people: readonly (string | undefined)[],
  ) =>
    send.push(
      ...[...new Set(people)].flatMap(to =>
        to && to !== news.actor ? [{ to, kind }] : [],
      ),
    );

  switch (news.type) {
    case 'item':
      tell('question', [gameAuthor(news.game)]);
      return { send, close: null };
    case 'reply':
      // The author of the item goes on with it: the creator of the game reads it
      if (news.itemBy === news.actor) tell('question', [gameAuthor(news.game)]);
      else tell('reply', [news.itemBy]);
      return { send, close: null };
    case 'closed':
      tell('closed', [news.itemBy]);
      return { send, close: null };
  }

  const { actor, before, after } = news;
  const author = gameAuthor(before);
  if (news.type === 'saved') {
    if (news.changed) tell('changed', [author]);
    const kept = voters(after);
    tell(
      'vote-lost',
      voters(before).filter(
        // The creator is told of the change itself
        id => !kept.includes(id) && !(news.changed && id === author),
      ),
    );
  } else {
    if (asksCheckers(news)) {
      const voted = voters(after);
      tell(
        'confirm',
        checkers.filter(id => id !== author && !voted.includes(id)),
      );
    } else if (
      after.status === EnumGameStatus.Review &&
      before.status === EnumGameStatus.Draft
    ) {
      tell('returned', [author]);
    }
    const was = before.status === EnumGameStatus.Published;
    const is = after.status === EnumGameStatus.Published;
    if (was !== is) {
      tell(is ? 'published' : 'revoked', [author, ...voters(before)]);
    }
  }

  const waited = before.status === EnumGameStatus.Review;
  const waits = after.status === EnumGameStatus.Review;
  return {
    send,
    close: !waited
      ? null
      : !waits
        ? { who: EVERYBODY }
        : news.type === 'state'
          ? { who: actor }
          : null,
  };
}
