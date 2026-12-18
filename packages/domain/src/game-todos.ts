/** An item of the to-do list of a game: open until somebody closes it (GLOSSARY: Чек-лист игры). */
export interface TodoState {
  doneAt?: string | Date | null;
}

/** How many items of the list are still open; they stop the confirmation of the game (S10.99). */
export function openTodos(todos: readonly TodoState[] | null | undefined) {
  return (todos ?? []).filter(todo => !todo.doneAt).length;
}
