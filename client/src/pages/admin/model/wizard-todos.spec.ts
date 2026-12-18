import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { GameService } from '@entities/game';
import { NewGameStore } from '@features/game-edit';
import type { GameTodo } from '@sfl/schemas';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { WizardTodos } from './wizard-todos';

const todo = (over: Partial<GameTodo> = {}): GameTodo => ({
  id: 't1',
  text: 'Who passed for #2?',
  step: 4,
  place: 'Goal order',
  createdBy: 'u1',
  createdByName: 'Anna',
  createdAt: '2026-12-18T10:00:00.000Z',
  doneAt: null,
  ...over,
});

function setup(id: string | undefined, list: GameTodo[] = []) {
  const game = signal<{ id?: string; todos?: GameTodo[] }>({
    id,
    todos: list,
  });
  const api = {
    addTodo: vi.fn((_: string, body: { text: string }) =>
      of({ todos: [...game().todos!, todo({ id: 'new', text: body.text })] }),
    ),
    patchTodo: vi.fn((_: string, todoId: string, p: { done?: boolean }) =>
      of({
        todos: game().todos!.map(t =>
          t.id === todoId
            ? { ...t, doneAt: p.done ? '2026-12-18T11:00:00.000Z' : null }
            : t,
        ),
      }),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      WizardTodos,
      { provide: GameService, useValue: api },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      {
        provide: NewGameStore,
        useValue: { game, gameId: () => game().id },
      },
    ],
  });
  const todos = TestBed.inject(WizardTodos);
  TestBed.tick();
  return { todos, api, game };
}

describe('WizardTodos (S10.99)', () => {
  it('takes the list of the loaded game and counts the open items by step', () => {
    const { todos } = setup('g1', [
      todo(),
      todo({ id: 't2', step: 2 }),
      todo({ id: 't3', step: 2, doneAt: '2026-12-18T11:00:00.000Z' }),
      todo({ id: 't4', step: undefined }),
    ]);

    expect(todos.open()).toBe(3);
    expect(todos.openOnStep(2)).toBe(1);
    expect(todos.openOnStep(4)).toBe(1);
    expect(todos.openOnStep(0)).toBe(0);
  });

  it('adds an item to a saved game at once, with the step it is about', () => {
    const { todos, api } = setup('g1');

    todos.add('Check the draft', 2, 'Draft');

    expect(api.addTodo).toHaveBeenCalledWith('g1', {
      text: 'Check the draft',
      step: 2,
      place: 'Draft',
    });
    expect(todos.items().map(t => t.text)).toEqual(['Check the draft']);
  });

  it('keeps the items of a new game until it is saved, then sends them', () => {
    const { todos, api, game } = setup(undefined);

    todos.add('Is it Kaspars?', 3, 'Draft');
    expect(api.addTodo).not.toHaveBeenCalled();
    expect(todos.open()).toBe(1);
    expect(todos.items()[0].createdByName).toBe('you');

    game.set({ id: 'g9', todos: [] });
    TestBed.tick();

    expect(api.addTodo).toHaveBeenCalledWith('g9', {
      text: 'Is it Kaspars?',
      step: 3,
      place: 'Draft',
    });
  });

  it('closes an item and opens it again; the row is busy while it saves', () => {
    const { todos, api } = setup('g1', [todo()]);
    const answer = new Subject<{ todos: GameTodo[] }>();
    api.patchTodo.mockReturnValueOnce(answer as never);

    todos.toggle(todos.items()[0]);
    expect(todos.busy().has('t1')).toBe(true);
    answer.next({ todos: [todo({ doneAt: '2026-12-18T11:00:00.000Z' })] });
    answer.complete();

    expect(todos.busy().has('t1')).toBe(false);
    expect(todos.open()).toBe(0);
    expect(api.patchTodo).toHaveBeenCalledWith('g1', 't1', { done: true });
  });

  it('an empty text adds nothing', () => {
    const { todos, api } = setup('g1');
    todos.add('   ', 0, 'Game');
    expect(api.addTodo).not.toHaveBeenCalled();
  });
});
