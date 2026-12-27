import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { IGameDTO } from '@entities/game';
import { todoAnswered, todoClosing } from '@sfl/domain';
import { GAME_TODO_MAX, type GameTodo } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';

/** An item to close; the admin gives a reason for the item of another person. */
export interface TodoClose {
  id: string;
  reason?: string;
}

/**
 * The open questions and comments of a game in the list of the games (S10.100): read without the
 * wizard, closed by their author, by the admin with a reason (S10.157).
 */
@Component({
  selector: 'sfl-open-todos',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 0 8px 10px;
      border-left: 3px solid var(--sfl-note);
      overflow-wrap: anywhere;
      white-space: normal;
      text-align: left;
      color: var(--sfl-text);
    }
    .item + .item {
      margin-top: 8px;
    }
    .meta,
    .replies {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .meta b {
      color: var(--sfl-note);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .line input {
      flex: 1 1 160px;
      min-width: 0;
    }
  `,
  template: `
    <ul [attr.aria-label]="'Open items of game ' + game().number">
      @for (item of items(); track item.id) {
        @let right = closing(item);
        <li
          class="item"
          [attr.data-open-todo]="item.id"
        >
          <span>{{ item.text }}</span>
          <span class="meta">
            <b>{{ item.kind === 'comment' ? 'Comment' : 'Question' }}</b>
            @if (item.place) {
              · {{ item.place }}
            }
            ·
            @if (right === 'own') {
              yours: you close it
            } @else {
              closes:
              <sfl-person-name
                [of]="item.createdBy"
                [text]="item.createdByName || 'someone'"
              />
            }
            @if (answered(item)) {
              ·
              <b>answered</b>
            }
          </span>
          @if (item.replies.length) {
            <ul
              class="replies"
              aria-label="Replies"
            >
              @for (r of item.replies; track r.id) {
                <li>
                  <sfl-person-name
                    [of]="r.createdBy"
                    [text]="r.createdByName || 'someone'"
                  />
                  <span [textContent]="': ' + r.text"></span>
                </li>
              }
            </ul>
          }
          @if (right === 'own') {
            <div>
              <button
                sflBtn
                size="sm"
                variant="secondary"
                type="button"
                [disabled]="busy()"
                [attr.aria-label]="'Close: ' + item.text"
                (click)="closed.emit({ id: item.id })"
              >
                Close
              </button>
            </div>
          } @else if (right === 'with-reason') {
            @if (forcing() === item.id) {
              <form
                class="line"
                (submit)="force($event, item, reason.value)"
              >
                <input
                  #reason
                  class="k-input"
                  placeholder="Why, for its author"
                  autocomplete="off"
                  [attr.aria-label]="'Reason: ' + item.text"
                  [attr.maxlength]="max"
                />
                <button
                  sflBtn
                  size="sm"
                  variant="danger"
                  type="submit"
                  [disabled]="busy()"
                >
                  Close
                </button>
              </form>
            } @else {
              <div>
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  [attr.aria-label]="
                    'Close with a reason, as the admin: ' + item.text
                  "
                  (click)="forcing.set(item.id)"
                >
                  Close with a reason
                </button>
              </div>
            }
          }
        </li>
      }
    </ul>
  `,
})
export class OpenTodosComponent {
  private readonly auth = inject(AuthService);
  readonly game = input.required<IGameDTO>();
  readonly busy = input(false);
  readonly closed = output<TodoClose>();

  protected readonly max = GAME_TODO_MAX;
  /** The item the admin closes for its author: its field of the reason is shown. */
  protected readonly forcing = signal<string | null>(null);
  protected readonly items = computed(() =>
    (this.game().todos ?? []).filter(t => !t.doneAt),
  );
  protected readonly answered = todoAnswered;

  protected closing(todo: GameTodo) {
    return todoClosing(todo, this.auth.user()?.id ?? '', this.auth.isAdmin());
  }

  protected force(event: Event, item: GameTodo, reason: string) {
    event.preventDefault();
    if (!reason.trim()) return;
    this.closed.emit({ id: item.id, reason: reason.trim() });
  }
}
