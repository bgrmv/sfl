import {
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { GameService } from '@entities/game';
import { NewGameStore } from '@features/game-edit';
import { openTodos, todoAnswered, todoClosing } from '@sfl/domain';
import type { GameTodo, GameTodoKind } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';
import { concatMap, from, Observable, of, tap } from 'rxjs';

/** An item kept in the page until the new game gets its id: then it is sent. */
const LOCAL = 'local-';

/**
 * The to-do list of the game in the wizard (S10.99, GLOSSARY: Чек-лист игры): questions and
 * comments of who fills and checks the game. Not a part of the form: an item is saved at once by
 * its own route, without the lease, and does not make the form "changed". A new game keeps its
 * items in the page and sends them once it is saved.
 */
@Injectable()
export class WizardTodos {
  private readonly store = inject(NewGameStore);
  private readonly api = inject(GameService);
  private readonly notify = injectNotifier();
  private readonly auth = inject(AuthService);

  private readonly list = signal<GameTodo[]>([]);
  /** The items: open first in the order added, then the closed ones. */
  readonly items = computed(() => this.list());
  readonly open = computed(() => openTodos(this.list()));
  readonly openItems = computed(() => this.list().filter(t => !t.doneAt));
  /** The rows being saved: their checkbox waits (instant-save controls). */
  readonly busy = signal<ReadonlySet<string>>(new Set());

  private readonly serverList = computed(() => this.store.game().todos);
  private local = 0;

  constructor() {
    // The list of the loaded or saved game; the reference changes only with an answer of the server
    effect(() => {
      const fromServer = this.serverList();
      untracked(() => {
        const pending = this.list().filter(t => t.id.startsWith(LOCAL));
        this.list.set([...(fromServer ?? []), ...pending]);
      });
    });
    // A game saved here gets its id: the items kept in the page go to the server
    effect(() => {
      const id = this.store.gameId();
      if (!id) return;
      untracked(() => {
        this.sendPending(id).subscribe({
          error: e => this.notify.error(e as never),
        });
      });
    });
  }

  /**
   * Sends the items kept in the page to the game, one by one, in their order (S10.125). The
   * wizard calls it when it creates the game, before it leaves for the page of the new game.
   */
  sendPending(gameId: string): Observable<unknown> {
    const pending = this.list().filter(t => t.id.startsWith(LOCAL));
    if (!pending.length) return of(null);
    return from(pending).pipe(
      concatMap(t =>
        this.api.addTodo(gameId, {
          kind: t.kind,
          text: t.text,
          ...(t.step === undefined ? {} : { step: t.step }),
          place: t.place,
        }),
      ),
      tap(game => this.take(game.todos, [])),
    );
  }

  openOnStep(step: number) {
    return openTodos(this.list().filter(t => t.step === step));
  }

  /** What the signed-in person may do with the item: close it, with a reason, or not at all. */
  closing(todo: GameTodo) {
    if (todo.id.startsWith(LOCAL)) return 'own';
    return todoClosing(todo, this.auth.user()?.id ?? '', this.auth.isAdmin());
  }

  /** Somebody answered: the author of the item looks and closes it. */
  answered(todo: GameTodo) {
    return todoAnswered(todo);
  }

  /** An item of a game not created yet has nobody to answer it. */
  canReply(todo: GameTodo) {
    return !todo.id.startsWith(LOCAL);
  }

  reply(todo: GameTodo, text: string, done: () => void = () => {}) {
    const clean = text.trim();
    const id = this.store.gameId();
    if (!clean || !id || !this.canReply(todo)) return;
    this.save(this.api.replyTodo(id, todo.id, { text: clean }), todo.id, done);
  }

  add(
    text: string,
    step: number | undefined,
    place: string,
    kind: GameTodoKind = 'question',
  ) {
    const clean = text.trim();
    if (!clean) return;
    const id = this.store.gameId();
    const body = {
      kind,
      text: clean,
      ...(step === undefined ? {} : { step }),
      place: step === undefined ? '' : place,
    };
    if (!id) {
      this.list.update(list => [
        ...list,
        {
          id: `${LOCAL}${++this.local}`,
          ...body,
          createdBy: '',
          createdByName: 'you',
          createdAt: new Date().toISOString(),
          doneAt: null,
          replies: [],
        },
      ]);
      return;
    }
    this.save(this.api.addTodo(id, body), null);
  }

  /**
   * Closes the item or opens it again; the admin gives a `reason` for the item of another person.
   * An item of a new game changes in the page.
   */
  toggle(todo: GameTodo, reason?: string, saved: () => void = () => {}) {
    const done = !todo.doneAt;
    const id = this.store.gameId();
    if (!id || todo.id.startsWith(LOCAL)) {
      this.list.update(list =>
        list.map(t =>
          t.id === todo.id
            ? { ...t, doneAt: done ? new Date().toISOString() : null }
            : t,
        ),
      );
      return;
    }
    this.save(
      this.api.patchTodo(id, todo.id, { done, ...(reason ? { reason } : {}) }),
      todo.id,
      saved,
    );
  }

  private save(
    request: Observable<{ todos?: GameTodo[] }>,
    row: string | null,
    done: () => void = () => {},
  ) {
    if (row) this.busy.update(set => new Set(set).add(row));
    request.subscribe({
      next: game => {
        this.take(
          game.todos,
          this.list().filter(t => t.id.startsWith(LOCAL)),
        );
        this.release(row);
        done();
      },
      error: e => {
        this.release(row);
        this.notify.error(e as never);
      },
    });
  }

  private take(todos: GameTodo[] | undefined, pending: GameTodo[]) {
    this.list.set([...(todos ?? []), ...pending]);
  }

  private release(row: string | null) {
    if (!row) return;
    this.busy.update(set => {
      const next = new Set(set);
      next.delete(row);
      return next;
    });
  }
}
