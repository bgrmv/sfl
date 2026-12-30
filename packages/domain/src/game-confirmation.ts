import { EnumGameStatus } from '@sfl/schemas';

import { isFriendly, type KindOfGame } from './game-kind.js';
import { openTodos, type TodoState } from './game-todos.js';

/**
 * Why a person may not confirm a game (GLOSSARY: confirmation, S10.35, S10.142): it is not a
 * draft or on review, he confirmed it already, its to-do list has open items (S10.99), or it
 * is a draft and he is not its creator (the creator sends it to review with the first vote),
 * unless he sends his own change of a returned game back to the creator (S10.158).
 */
export type ConfirmationRefusal = 'status' | 'twice' | 'todos' | 'author-first';

export interface GameToConfirm extends KindOfGame {
  /** A status of the API; the client adds its own placeholders, so any string is read. */
  status?: string;
  confirmations?: readonly { accountId?: string }[];
  /** Who created the game; a game saved before the field has the first of its editors. */
  createdBy?: string;
  /** Who saved the game; a game saved before the record has none. */
  editors?: readonly string[];
  /** The checker whose change made a draft of a game on review, while it is the last change. */
  returnedBy?: string | null;
  /** The to-do list of the game: an open item stops the confirmation. */
  todos?: readonly TodoState[];
}

/** The creator of the game: `createdBy`, or the first who saved it before the field. */
export function gameAuthor(game: GameToConfirm): string | undefined {
  return game.createdBy ?? game.editors?.[0];
}

/**
 * The new creator of a game after a save, or undefined when he stays. A game can begin as a note
 * (S10.40): its creator is the person who fills the statistics first, not who pasted the text.
 */
export function creatorAfterSave(
  stored: { statistics: number },
  statistics: number,
  accountId: string,
): string | undefined {
  return stored.statistics === 0 && statistics > 0 ? accountId : undefined;
}

/** A game that takes votes: a draft (the creator's) or a game on review (anybody's). */
export function takesVotes(game: GameToConfirm): boolean {
  return (
    game.status === undefined ||
    game.status === EnumGameStatus.Draft ||
    game.status === EnumGameStatus.Review
  );
}

/**
 * Whether this person may confirm the game now. A friendly game is published by any one person
 * (S10.227). Else the creator votes first and sends the draft
 * to review; then anybody else, the people who changed the game too. Null when he may.
 */
export function confirmationRefusal(
  game: GameToConfirm,
  accountId: string,
): ConfirmationRefusal | null {
  if (!takesVotes(game)) return 'status';
  const confirmed = (game.confirmations ?? []).map(c => c.accountId);
  if (confirmed.includes(accountId)) return 'twice';
  if (openTodos(game.todos)) return 'todos';
  if (isFriendly(game)) return null;
  const author = gameAuthor(game);
  if (
    game.status !== EnumGameStatus.Review &&
    author !== undefined &&
    author !== accountId &&
    game.returnedBy !== accountId
  ) {
    return 'author-first';
  }
  return null;
}

/**
 * The vote of this person sends his own change back to the creator (S10.158): the game is a
 * draft because he changed it on review. It counts as his vote, the creator's one publishes.
 */
export function sendsBack(game: GameToConfirm, accountId: string): boolean {
  return (
    game.status === EnumGameStatus.Draft &&
    game.returnedBy === accountId &&
    gameAuthor(game) !== accountId
  );
}

/**
 * Who may send the game back after `editorId` changed the content: a checker who changed a game
 * on review or one already returned; nobody once the creator changes it himself. Additions
 * (S10.226) change nothing here.
 */
export function returnedAfterEdit(
  game: GameToConfirm,
  editorId: string,
  onlyAdditions = false,
): string | null {
  if (onlyAdditions) return game.returnedBy ?? null;
  const author = gameAuthor(game);
  if (author === undefined || editorId === author) return null;
  return game.status === EnumGameStatus.Review || game.returnedBy
    ? editorId
    : null;
}

/**
 * The status after the vote of this person: published by two different people, one of them
 * the creator; otherwise on review (GLOSSARY: confirmation). A friendly game takes one (S10.227).
 */
export function statusAfterConfirmation(
  game: GameToConfirm,
  accountId: string,
): EnumGameStatus.Review | EnumGameStatus.Published {
  if (isFriendly(game)) return EnumGameStatus.Published;
  const voters = new Set([
    ...(game.confirmations ?? []).map(c => c.accountId),
    accountId,
  ]);
  const author = gameAuthor(game);
  return voters.size >= 2 && (author === undefined || voters.has(author))
    ? EnumGameStatus.Published
    : EnumGameStatus.Review;
}

/**
 * The status and the votes after `editorId` changed the content. A vote is for the version the
 * voter saw, so a change takes the votes of the others back: on review the creator's vote stays
 * only when he made the change himself. Without his vote the game is a draft again and he votes
 * first: nobody publishes his own change before the creator has seen it (S13.6). A save of
 * nothing but the additions (`onlyAdditionsChanged`, S10.226) leaves the votes and the status, and
 * so does any change of a published friendly game (S10.227).
 */
export function afterEdit<T extends { accountId?: string }, S>(
  game: Omit<GameToConfirm, 'confirmations' | 'status'> & {
    status: S;
    confirmations?: readonly T[];
  },
  editorId: string,
  onlyAdditions = false,
): { status: S | EnumGameStatus.Draft; confirmations: T[] } {
  if (
    onlyAdditions ||
    (isFriendly(game) && (game.status as unknown) === EnumGameStatus.Published)
  ) {
    return {
      status: game.status,
      confirmations: [...(game.confirmations ?? [])],
    };
  }
  if (game.status !== EnumGameStatus.Review) {
    return { status: game.status, confirmations: [] };
  }
  const author = gameAuthor(game as GameToConfirm);
  const kept =
    editorId === author
      ? (game.confirmations ?? []).filter(c => c.accountId === author)
      : [];
  return {
    status: kept.length ? game.status : EnumGameStatus.Draft,
    confirmations: kept,
  };
}

/**
 * A person takes his vote back: the creator's takes the game back to a draft without votes,
 * a checker's leaves the others, and a published game goes back to review.
 */
export function afterUnconfirm<T extends { accountId?: string }>(
  game: Omit<GameToConfirm, 'confirmations'> & { confirmations?: readonly T[] },
  accountId: string,
): { status: EnumGameStatus; confirmations: T[] } {
  const author = gameAuthor(game);
  const left = (game.confirmations ?? []).filter(
    c => c.accountId !== accountId,
  );
  if (accountId === author || !left.length) {
    return { status: EnumGameStatus.Draft, confirmations: [] };
  }
  // A game confirmed before the creator's vote came first waits for it as a draft
  if (author !== undefined && !left.some(c => c.accountId === author)) {
    return { status: EnumGameStatus.Draft, confirmations: left };
  }
  return { status: EnumGameStatus.Review, confirmations: left };
}
