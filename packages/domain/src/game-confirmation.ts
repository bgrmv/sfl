import { EnumGameStatus } from '@sfl/schemas';

import { openTodos, type TodoState } from './game-todos.js';

/**
 * Why a person may not confirm a game (GLOSSARY: confirmation, S10.35, S10.142): it is not a
 * draft or on review, he confirmed it already, its to-do list has open items (S10.99), or it
 * is a draft and he is not its creator (the creator sends it to review with the first vote).
 */
export type ConfirmationRefusal = 'status' | 'twice' | 'todos' | 'author-first';

export interface GameToConfirm {
  /** A status of the API; the client adds its own placeholders, so any string is read. */
  status?: string;
  confirmations?: readonly { accountId?: string }[];
  /** Who created the game; a game saved before the field has the first of its editors. */
  createdBy?: string;
  /** Who saved the game; a game saved before the record has none. */
  editors?: readonly string[];
  /** The to-do list of the game: an open item stops the confirmation. */
  todos?: readonly TodoState[];
}

/** The creator of the game: `createdBy`, or the first who saved it before the field. */
export function gameAuthor(game: GameToConfirm): string | undefined {
  return game.createdBy ?? game.editors?.[0];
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
 * Whether this person may confirm the game now. The creator votes first and sends the draft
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
  const author = gameAuthor(game);
  if (
    game.status !== EnumGameStatus.Review &&
    author !== undefined &&
    author !== accountId
  ) {
    return 'author-first';
  }
  return null;
}

/**
 * The status after the vote of this person: published by two different people, one of them
 * the creator; otherwise on review (GLOSSARY: confirmation).
 */
export function statusAfterConfirmation(
  game: GameToConfirm,
  accountId: string,
): EnumGameStatus.Review | EnumGameStatus.Published {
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
 * The votes that stay after a change of the content: on review the creator's vote stays and
 * the votes of the checkers go, they check the new version; a draft has none to keep.
 */
export function confirmationsAfterEdit<T extends { accountId?: string }>(
  game: Omit<GameToConfirm, 'confirmations'> & { confirmations?: readonly T[] },
): T[] {
  if (game.status !== EnumGameStatus.Review) return [];
  const author = gameAuthor(game);
  return (game.confirmations ?? []).filter(c => c.accountId === author);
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
