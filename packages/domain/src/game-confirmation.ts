import { openTodos, type TodoState } from './game-todos.js';

/**
 * Why a person may not confirm a draft (GLOSSARY: confirmation, S10.35): confirmed it already,
 * would publish it with another who filled it too, or the to-do list has open items (S10.99).
 */
export type ConfirmationRefusal = 'twice' | 'todos' | 'fillers';

export interface GameToConfirm {
  confirmations?: readonly { accountId?: string }[];
  /** Who saved the game; a game saved before the record has none. */
  editors?: readonly string[];
  /** The to-do list of the game: an open item stops the confirmation. */
  todos?: readonly TodoState[];
}

/**
 * Two different people publish a draft, and at least one of them did not fill it:
 * the one who filled the game may confirm, but not together with another who filled
 * it too; and only when every item of its to-do list is closed. Null when the person may confirm.
 */
export function confirmationRefusal(
  game: GameToConfirm,
  accountId: string,
): ConfirmationRefusal | null {
  const confirmed = (game.confirmations ?? []).map(c => c.accountId);
  if (confirmed.includes(accountId)) return 'twice';
  if (openTodos(game.todos)) return 'todos';
  const editors = new Set(game.editors ?? []);
  const after = [...confirmed, accountId];
  const publishes = new Set(after).size >= 2;
  if (publishes && after.every(id => id !== undefined && editors.has(id))) {
    return 'fillers';
  }
  return null;
}
