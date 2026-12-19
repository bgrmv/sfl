import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { GAME_TODO_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardTodos } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';
import { WizardFloatComponent } from './wizard-float';

/**
 * The to-do list of the game (S10.99) as a panel over the wizard: questions and comments of who
 * fills and checks the game. Amber when something is open, so it is not taken for the grey
 * review of the round; it starts in the left corner, the review in the right one. An item is
 * saved at once; open items stop the confirmation.
 */
@Component({
  selector: 'sfl-wizard-todos',
  imports: [WizardFloatComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .list {
      flex: 1 1 auto;
      min-height: 0;
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }
    .item {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      padding: 6px 0;
      border-bottom: 1px solid var(--sfl-border);
    }
    .item input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 2px 0 0;
      accent-color: var(--sfl-note);
    }
    .text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-wrap: anywhere;
    }
    .meta {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .place {
      color: var(--sfl-note);
    }
    .done .words {
      text-decoration: line-through;
      color: var(--sfl-muted);
    }
    .count {
      padding: 1px 6px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-note);
      color: var(--sfl-on-note);
      font-weight: 700;
      letter-spacing: 0;
    }
    details summary {
      padding: 6px 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
      cursor: pointer;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .about {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .empty {
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
  `,
  template: `
    <sfl-wizard-float
      name="to-do list"
      foldName="to-do list"
      id="todos"
      icon="check"
      [badge]="t.open() || null"
      [label]="title()"
      [title]="title()"
      [tone]="t.open() ? 'open' : 'ok'"
    >
      @if (!t.items().length) {
        <p class="empty">
          Nothing to check. Ask a question or leave a comment for who checks the
          game; open items stop the confirmation.
        </p>
      }
      <ul
        class="list"
        aria-label="Open items"
      >
        @for (item of openItems(); track item.id) {
          <li class="item">
            <input
              type="checkbox"
              [id]="'wz-todo-' + item.id"
              [checked]="false"
              [disabled]="t.busy().has(item.id)"
              (change)="t.toggle(item)"
            />
            <label
              class="text"
              [for]="'wz-todo-' + item.id"
            >
              <span class="words">{{ item.text }}</span>
              <span class="meta">
                @if (item.place) {
                  <span class="place">{{ item.place }}</span>
                  ·
                }
                {{ item.createdByName || 'someone' }}
              </span>
            </label>
          </li>
        }
      </ul>
      @if (doneItems().length) {
        <details>
          <summary>{{ doneItems().length }} done</summary>
          <ul
            class="list"
            aria-label="Done items"
          >
            @for (item of doneItems(); track item.id) {
              <li class="item done">
                <input
                  type="checkbox"
                  [id]="'wz-todo-' + item.id"
                  [checked]="true"
                  [disabled]="t.busy().has(item.id)"
                  (change)="t.toggle(item)"
                />
                <label
                  class="text"
                  [for]="'wz-todo-' + item.id"
                >
                  <span class="words">{{ item.text }}</span>
                  <span class="meta">
                    @if (item.place) {
                      <span class="place">{{ item.place }}</span>
                      ·
                    }
                    closed by {{ item.doneByName || 'someone' }}
                  </span>
                </label>
              </li>
            }
          </ul>
        </details>
      }
      <form (submit)="add($event)">
        <input
          class="k-input"
          id="wz-todo-new"
          aria-label="Add a question or comment"
          placeholder="Add a question or comment…"
          autocomplete="off"
          [attr.maxlength]="max"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
        />
        <label class="about">
          <input
            type="checkbox"
            [checked]="aboutStep()"
            (change)="aboutStep.set($any($event.target).checked)"
          />
          About this step: {{ w.steps[w.step()] }}
        </label>
      </form>
    </sfl-wizard-float>
  `,
})
export class WizardTodosComponent {
  protected readonly w = inject(WizardState);
  protected readonly t = inject(WizardTodos);
  protected readonly max = GAME_TODO_MAX;
  protected readonly draft = signal('');
  protected readonly aboutStep = signal(true);

  protected readonly openItems = computed(() =>
    this.t.items().filter(i => !i.doneAt),
  );
  protected readonly doneItems = computed(() =>
    this.t.items().filter(i => !!i.doneAt),
  );
  protected readonly title = computed(() => {
    const open = this.t.open();
    return open ? `To check · ${open} open` : 'To check · all done';
  });

  protected add(event: Event) {
    event.preventDefault();
    const step = this.aboutStep() ? this.w.step() : undefined;
    this.t.add(this.draft(), step, this.w.steps[this.w.step()]);
    this.draft.set('');
  }
}
