/** An item of the to-do list of a game: open until somebody closes it (GLOSSARY: Чек-лист игры). */
export interface TodoState {
  doneAt?: string | Date | null;
}

/** How many items of the list are still open; they stop the confirmation of the game (S10.99). */
export function openTodos(todos: readonly TodoState[] | null | undefined) {
  return (todos ?? []).filter(todo => !todo.doneAt).length;
}

/** What an item is about, narrower than a step: a player or a goal by its number (S10.100). */
export type TodoTarget = { playerId: string } | { goal: number };

/** The open items about this player or this goal: the flag of its row. */
export function openTodosAbout<
  T extends TodoState & { playerId?: string; goal?: number },
>(todos: readonly T[] | null | undefined, target: TodoTarget): T[] {
  return (todos ?? []).filter(
    todo =>
      !todo.doneAt &&
      ('goal' in target
        ? todo.goal === target.goal
        : todo.playerId === target.playerId),
  );
}

/** An item with its author and the replies under it (S10.157). */
export interface TodoThread extends TodoState {
  createdBy?: string;
  replies?: readonly { createdBy?: string }[] | null;
}

/** `own`: closes freely; `with-reason`: only with a reason; `no`: may not. */
export type TodoClosing = 'own' | 'with-reason' | 'no';

/**
 * Whether this person may close the item or open it again (GLOSSARY: Чек-лист игры): only its
 * author; the admin does it for him with a reason, so a lost author does not block the game.
 */
export function todoClosing(
  todo: TodoThread,
  accountId: string,
  isAdmin: boolean,
): TodoClosing {
  if (todo.createdBy === accountId) return 'own';
  return isAdmin ? 'with-reason' : 'no';
}

/** The item is open and somebody else had the last word: its author looks and closes it. */
export function todoAnswered(todo: TodoThread): boolean {
  const last = todo.replies?.at(-1);
  return !todo.doneAt && !!last && last.createdBy !== todo.createdBy;
}
