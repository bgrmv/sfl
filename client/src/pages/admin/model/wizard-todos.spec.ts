import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { GameService } from '@entities/game';
import { NewGameStore } from '@features/game-edit';
import type { GameTodo } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { WizardTodos } from './wizard-todos';

const todo = (over: Partial<GameTodo> = {}): GameTodo => ({
  id: 't1',
  kind: 'question',
  text: 'Who passed for #2?',
  step: 4,
  place: 'Goal order',
  createdBy: 'u1',
  createdByName: 'Anna',
  createdAt: '2026-12-18T10:00:00.000Z',
  doneAt: null,
  replies: [],
  ...over,
});

function setup(
  id: string | undefined,
  list: GameTodo[] = [],
  roles = ['EDITOR'],
) {
  const game = signal<{ id?: string; todos?: GameTodo[] }>({
    id,
    todos: list,
  });
  const api = {
    addTodo: vi.fn((_: string, body: { text: string }) =>
      of({ todos: [...game().todos!, todo({ id: 'new', text: body.text })] }),
    ),
    replyTodo: vi.fn((...sent: [string, string, { text: string }]) =>
      of({ todos: sent.length ? game().todos! : [] }),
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
      { provide: AuthService, useValue: authStub(roles) },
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
      kind: 'question',
      text: 'Check the draft',
      step: 2,
      place: 'Draft',
    });
    expect(todos.items().map(t => t.text)).toEqual(['Check the draft']);
  });

  it('keeps the items of a new game until it is saved, then sends them', () => {
    const { todos, api, game } = setup(undefined);

    todos.add('Is it Kaspars?', 3, 'Draft', 'comment');
    expect(api.addTodo).not.toHaveBeenCalled();
    expect(todos.open()).toBe(1);
    expect(todos.items()[0].createdByName).toBe('you');

    game.set({ id: 'g9', todos: [] });
    TestBed.tick();

    expect(api.addTodo).toHaveBeenCalledWith('g9', {
      kind: 'comment',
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

  it('its author closes an item, nobody else does; the admin gives a reason (S10.157)', () => {
    const mine = todo({ createdBy: 'me' });
    const { todos } = setup('g1', [mine, todo()]);
    expect(todos.closing(mine)).toBe('own');
    expect(todos.closing(todo())).toBe('no');

    TestBed.resetTestingModule();
    const admin = setup('g1', [todo()], ['ADMIN']);
    expect(admin.todos.closing(todo())).toBe('with-reason');
    const saved = vi.fn();
    admin.todos.toggle(todo(), 'He left', saved);
    expect(admin.api.patchTodo).toHaveBeenCalledWith('g1', 't1', {
      done: true,
      reason: 'He left',
    });
    expect(saved).toHaveBeenCalled();
  });

  it('a reply is trimmed and sent; the words are kept until the server has them', () => {
    const { todos, api } = setup('g1', [todo()]);
    const answer = new Subject<{ todos: GameTodo[] }>();
    api.replyTodo.mockReturnValueOnce(answer as never);
    const sent = vi.fn();

    todos.reply(todo(), '  By foot ', sent);
    expect(api.replyTodo).toHaveBeenCalledWith('g1', 't1', { text: 'By foot' });
    expect(sent).not.toHaveBeenCalled();
    answer.next({ todos: [todo()] });
    expect(sent).toHaveBeenCalledTimes(1);

    todos.reply(todo(), '  ');
    expect(api.replyTodo).toHaveBeenCalledTimes(1);
  });

  it('an item goes with its player or its goal, and the flag counts the open ones (S10.100)', () => {
    const { todos, api } = setup('g1', [
      todo({ playerId: 'p1' }),
      todo({ id: 't2', goal: 2, doneAt: '2026-12-18T11:00:00.000Z' }),
    ]);
    expect(todos.about({ playerId: 'p1' }).map(t => t.id)).toEqual(['t1']);
    expect(todos.about({ goal: 2 })).toEqual([]);

    todos.add('By head?', 4, 'Goal order · #2', 'question', { goal: 2 });
    expect(api.addTodo).toHaveBeenCalledWith('g1', {
      kind: 'question',
      text: 'By head?',
      step: 4,
      place: 'Goal order · #2',
      goal: 2,
    });
  });

  it('an item of a new game keeps its player until it is sent', () => {
    const { todos, api, game } = setup(undefined);
    todos.add('In BMW?', 2, 'Draft · Kaspars', 'question', { playerId: 'p1' });
    expect(todos.about({ playerId: 'p1' })).toHaveLength(1);

    game.set({ id: 'g9', todos: [] });
    TestBed.tick();
    expect(api.addTodo).toHaveBeenCalledWith(
      'g9',
      expect.objectContaining({ playerId: 'p1' }),
    );
  });

  it('the author changes the words of his item; the same or empty words are not sent', () => {
    const mine = todo({ createdBy: 'me' });
    const { todos, api } = setup('g1', [mine]);
    const saved = vi.fn();

    todos.edit(mine, '  ', saved);
    expect(saved).not.toHaveBeenCalled();
    todos.edit(mine, mine.text, saved);
    expect(saved).toHaveBeenCalledTimes(1);
    expect(api.patchTodo).not.toHaveBeenCalled();

    todos.edit(mine, ' Who passed for #3? ', saved);
    expect(api.patchTodo).toHaveBeenCalledWith('g1', 't1', {
      text: 'Who passed for #3?',
    });
    expect(saved).toHaveBeenCalledTimes(2);
  });

  it('the words of an item of a new game change in the page', () => {
    const { todos, api } = setup(undefined);
    todos.add('Is it Kaspar?', 3, 'Statistics');
    todos.edit(todos.items()[0], 'Is it Kaspars?');
    expect(todos.items()[0].text).toBe('Is it Kaspars?');
    expect(api.patchTodo).not.toHaveBeenCalled();
  });
});
