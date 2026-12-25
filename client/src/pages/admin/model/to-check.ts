import { openTodos } from '@sfl/domain';
import type { GameTodo } from '@sfl/schemas';

/**
 * What keeps a game from the vote, the three sections of "To check" (GLOSSARY: Чек-лист игры,
 * S10.157). The wizard, its steps, Confirm and "Games on review" count with it, so they agree.
 */
export interface ToCheck {
  /** Required items still empty or broken. */
  required: number;
  questions: number;
  comments: number;
  total: number;
}

type Item = Pick<GameTodo, 'doneAt'> & Partial<GameTodo>;

export function countToCheck(
  required: number,
  todos: readonly Item[] | null | undefined,
): ToCheck {
  const all = todos ?? [];
  const comments = openTodos(all.filter(t => t.kind === 'comment'));
  const questions = openTodos(all) - comments;
  return {
    required,
    questions,
    comments,
    total: required + questions + comments,
  };
}

/** "2 required · 1 question", empty when everything is done. */
export function toCheckText(c: ToCheck): string {
  const some = (n: number, word: string) =>
    n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : [];
  return [
    ...(c.required ? [`${c.required} required`] : []),
    ...some(c.questions, 'question'),
    ...some(c.comments, 'comment'),
  ].join(' · ');
}

/** Whose open items they are: only they close them; the signed-in person is "you", first. */
export function closersOf(
  todos: readonly Item[] | null | undefined,
  me: string | undefined,
): string {
  const open = (todos ?? []).filter(t => !t.doneAt);
  const mine = open.some(t => !!me && t.createdBy === me);
  const others = new Set(
    open
      .filter(t => !me || t.createdBy !== me)
      .map(t => t.createdByName || 'someone'),
  );
  const names = [...(mine ? ['you'] : []), ...others];
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
