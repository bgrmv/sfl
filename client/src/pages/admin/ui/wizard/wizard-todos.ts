import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  untracked,
} from '@angular/core';
import { GAME_TODO_MAX, type GameTodo, type GameTodoKind } from '@sfl/schemas';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardTodos, type TodoAsked } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';
import { WizardChecksComponent } from './wizard-checks';

type SectionId = 'required' | GameTodoKind;

/**
 * "To check" (S10.99, S10.157), a menu of the toolbar of the wizard (S10.124): what the game
 * still needs, the questions and the comments of who fills and checks it. Three sections, closed
 * at first, each with the number of its open items. An item is saved at once; only its author
 * closes it, the others answer under it, the admin closes it with a reason.
 */
@Component({
  selector: 'sfl-wizard-todos',
  imports: [NgTemplateOutlet, WizardChecksComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    h3 {
      margin: 0;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-height: var(--sfl-target);
      padding: 0 4px;
      border: 0;
      border-bottom: 1px solid var(--sfl-border);
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
      text-align: left;
      cursor: pointer;
    }
    .head:hover {
      color: var(--sfl-accent);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .head .name {
      flex: 1 1 auto;
    }
    .arrow {
      transition: transform 0.15s;
    }
    .head[aria-expanded='true'] .arrow {
      transform: rotate(90deg);
    }
    .count {
      min-width: 22px;
      padding: 2px 6px;
      box-sizing: border-box;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-note);
      color: var(--sfl-on-note);
      font: 700 var(--sfl-fs-label) / 1.4 var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .all {
      color: var(--sfl-pos);
      font-size: var(--sfl-fs-xs);
    }
    [hidden] {
      display: none;
    }
    .list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      padding: 8px;
      border-bottom: 1px solid var(--sfl-border);
    }
    .item > input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 2px 0 0;
      accent-color: var(--sfl-note);
    }
    /* The item a flag led to; inside, the panel cuts what is outside */
    .item:focus {
      outline: 2px solid var(--sfl-note);
      outline-offset: -2px;
    }
    .text {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .meta {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .place,
    .answered {
      color: var(--sfl-note);
    }
    .answered {
      font-weight: 600;
    }
    .done .words {
      text-decoration: line-through;
      color: var(--sfl-muted);
    }
    .replies {
      margin: 0;
      padding: 0 0 0 10px;
      border-left: 2px solid var(--sfl-border);
      list-style: none;
      font-size: var(--sfl-fs-sm);
    }
    .replies li + li {
      margin-top: 4px;
    }
    .line {
      display: flex;
      gap: 6px;
    }
    .line input {
      flex: 1 1 auto;
      min-width: 0;
    }
    .edit {
      flex-wrap: wrap;
    }
    .edit textarea {
      flex: 1 1 100%;
      box-sizing: border-box;
    }
    details summary {
      padding: 8px 4px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
      cursor: pointer;
    }
    .new {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 4px;
    }
    .about {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    p.about {
      margin: 0;
      color: var(--sfl-note);
    }
    .empty {
      margin: 0;
      padding: 8px 4px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    @media (prefers-reduced-motion: reduce) {
      .arrow {
        transition: none;
      }
    }
  `,
  template: `
    @for (s of sections(); track s.id) {
      <section [attr.data-section]="s.id">
        <h3>
          <button
            type="button"
            class="head"
            [attr.aria-expanded]="opened().has(s.id)"
            [attr.aria-controls]="'wz-check-' + s.id"
            (click)="toggleSection(s.id)"
          >
            <sfl-icon
              class="arrow"
              name="arrowRight"
              [size]="14"
            />
            <span class="name">{{ s.name }}</span>
            @if (s.open) {
              <span
                class="count"
                aria-hidden="true"
              >
                {{ s.open }}
              </span>
              <span class="k-visually-hidden">, {{ s.open }} open</span>
            } @else {
              <span class="all">
                <span class="k-visually-hidden">,</span>
                all done
              </span>
            }
          </button>
        </h3>
        <div
          [id]="'wz-check-' + s.id"
          [hidden]="!opened().has(s.id)"
        >
          @if (s.id === 'required') {
            <sfl-wizard-checks (fixed)="fixed.emit()" />
          } @else {
            @if (!s.items.length) {
              <p class="empty">{{ s.empty }}</p>
            }
            <ul
              class="list"
              [attr.aria-label]="'Open ' + s.name.toLowerCase()"
            >
              @for (item of s.items; track item.id) {
                @if (!item.doneAt) {
                  <ng-container
                    [ngTemplateOutlet]="row"
                    [ngTemplateOutletContext]="{ $implicit: item }"
                  />
                }
              }
            </ul>
            @if (s.done) {
              <details>
                <summary>{{ s.done }} closed</summary>
                <ul
                  class="list"
                  [attr.aria-label]="'Closed ' + s.name.toLowerCase()"
                >
                  @for (item of s.items; track item.id) {
                    @if (item.doneAt) {
                      <ng-container
                        [ngTemplateOutlet]="row"
                        [ngTemplateOutletContext]="{ $implicit: item }"
                      />
                    }
                  }
                </ul>
              </details>
            }
          }
        </div>
      </section>
    }

    <ng-template
      #row
      let-item
    >
      @let right = t.closing(item);
      <li
        class="item"
        [class.done]="item.doneAt"
        [attr.data-todo]="item.id"
        tabindex="-1"
      >
        @if (right === 'own') {
          <input
            type="checkbox"
            [id]="'wz-todo-' + item.id"
            [checked]="!!item.doneAt"
            [attr.aria-label]="editing() === item.id ? item.text : null"
            [disabled]="t.busy().has(item.id)"
            (change)="t.toggle(item)"
          />
        }
        <div class="text">
          @if (editing() === item.id) {
            <form
              class="line edit"
              data-edit
              (submit)="saveWords($event, item, words.value)"
              (keydown.escape)="$event.stopPropagation(); stopEdit(item)"
            >
              <textarea
                #words
                class="k-textarea"
                rows="3"
                [attr.aria-label]="'New words of: ' + item.text"
                [attr.maxlength]="max"
                [value]="item.text"
                (keydown.enter)="saveWords($event, item, words.value)"
              ></textarea>
              <button
                sflBtn
                size="sm"
                type="submit"
                [disabled]="t.busy().has(item.id)"
              >
                Save
              </button>
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="button"
                (click)="stopEdit(item)"
              >
                Cancel
              </button>
            </form>
          } @else if (right === 'own') {
            <label
              class="words"
              [for]="'wz-todo-' + item.id"
            >
              {{ item.text }}
            </label>
          } @else {
            <span class="words">{{ item.text }}</span>
          }
          <span class="meta">
            @if (item.place) {
              <span class="place">
                <sfl-people-text
                  [text]="item.place"
                  [people]="w.named()"
                />
              </span>
              ·
            }
            @if (item.doneAt) {
              closed by
              <sfl-person-name
                [of]="item.doneBy"
                [text]="item.doneByName || 'someone'"
              />
              &ngsp;
              @if (item.doneReason) {
                : {{ item.doneReason }}
              }
            } @else if (right === 'own') {
              yours: you close it
            } @else {
              closes:
              <sfl-person-name
                [of]="item.createdBy"
                [text]="item.createdByName || 'someone'"
              />
            }
            @if (t.answered(item)) {
              ·
              <span class="answered">answered</span>
            }
          </span>
          @if (right === 'own' && !item.doneAt && editing() !== item.id) {
            <div>
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="button"
                [attr.aria-label]="'Edit: ' + item.text"
                (click)="startEdit(item)"
              >
                Edit
              </button>
            </div>
          }
          @if (item.replies?.length) {
            <ul
              class="replies"
              aria-label="Replies"
            >
              @for (r of item.replies; track r.id) {
                <li>
                  {{ r.text }}
                  <span class="meta">
                    <sfl-person-name
                      [of]="r.createdBy"
                      [text]="r.createdByName || 'someone'"
                    />
                  </span>
                </li>
              }
            </ul>
          }
          @if (!item.doneAt && t.canReply(item)) {
            <form
              class="line"
              (submit)="reply($event, item, replyText)"
            >
              <input
                #replyText
                class="k-input"
                placeholder="Reply…"
                autocomplete="off"
                [attr.aria-label]="'Reply to: ' + item.text"
                [attr.maxlength]="max"
              />
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="submit"
                [disabled]="t.busy().has(item.id)"
                [attr.aria-label]="'Send the reply to: ' + item.text"
              >
                Reply
              </button>
            </form>
          }
          @if (right === 'with-reason') {
            @let verb = item.doneAt ? 'Open again' : 'Close';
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
                  [disabled]="t.busy().has(item.id)"
                >
                  {{ verb }}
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
                    verb + ' with a reason, as the admin: ' + item.text
                  "
                  (click)="forcing.set(item.id)"
                >
                  {{ verb }} with a reason
                </button>
              </div>
            }
          }
        </div>
      </li>
    </ng-template>

    @if (todosOn()) {
      <form
        class="new"
        (submit)="add($event)"
      >
        <sfl-segmented
          label="What to add"
          [options]="kinds"
          [value]="kind()"
          (changed)="kind.set($any($event))"
        />
        <input
          class="k-input"
          id="wz-todo-new"
          autocomplete="off"
          [attr.aria-label]="
            kind() === 'Comment' ? 'Add a comment' : 'Add a question'
          "
          [placeholder]="
            kind() === 'Comment' ? 'Add a comment…' : 'Add a question…'
          "
          [attr.maxlength]="max"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
        />
        @if (about(); as a) {
          <p
            class="about"
            data-about
          >
            <sfl-icon
              name="flag"
              [size]="14"
            />
            About:
            <sfl-people-text
              [text]="placeOf(a)"
              [people]="w.named()"
            />
            &ngsp;
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              [attr.aria-label]="'Not about ' + a.name"
              (click)="t.asked.set(null)"
            >
              ×
            </button>
          </p>
        } @else {
          <label class="about">
            <input
              type="checkbox"
              [checked]="aboutStep()"
              (change)="aboutStep.set($any($event.target).checked)"
            />
            About this step: {{ w.steps[w.step()] }}
          </label>
        }
      </form>
    }
  `,
})
export class WizardTodosComponent {
  protected readonly w = inject(WizardState);
  protected readonly t = inject(WizardTodos);
  private readonly features = inject(FeatureService);
  protected readonly todosOn = computed(() =>
    this.features.isOn('FF_ADMIN_TODO'),
  );
  protected readonly max = GAME_TODO_MAX;
  protected readonly kinds = ['Question', 'Comment'] as const;
  /** A step was opened from Required: the toolbar closes the panel. */
  readonly fixed = output<void>();

  protected readonly draft = signal('');
  protected readonly kind = signal<'Question' | 'Comment'>('Question');
  protected readonly aboutStep = signal(true);
  /** Closed at first, but for the sections a notification leads to (S10.159). */
  protected readonly opened = signal<ReadonlySet<SectionId>>(
    new Set(this.w.askedCheck() === 'questions' ? ['question', 'comment'] : []),
  );
  /** The item the admin closes or opens for its author: its field of the reason is shown. */
  protected readonly forcing = signal<string | null>(null);

  /** The own item whose words are being changed (S10.100). */
  protected readonly editing = signal<string | null>(null);
  /** The player or the goal of the pressed flag; another step forgets it. */
  protected readonly about = computed(() => {
    const asked = this.t.asked();
    return asked?.step === this.w.step() ? asked : null;
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // A pressed flag: its section opens and its first item takes the focus, or the field of a new one
    effect(() => {
      const asked = this.t.asked();
      if (!asked) return;
      untracked(() => {
        const first = this.t.about(asked.target)[0];
        if (first) {
          const section = first.kind === 'comment' ? 'comment' : 'question';
          this.opened.update(set => new Set(set).add(section));
        }
        this.focus(first ? `[data-todo="${first.id}"]` : '#wz-todo-new');
      });
    });
  }

  protected readonly sections = computed(() => {
    const left = this.w.toCheck();
    const of = (kind: GameTodoKind) =>
      this.t
        .items()
        .filter(i => (i.kind === 'comment') === (kind === 'comment'));
    const section = (
      id: SectionId,
      name: string,
      open: number,
      items: GameTodo[],
      empty = '',
    ) => ({ id, name, open, items, empty, done: items.length - open });
    return [
      section('required', 'Required', left.required, []),
      ...(this.todosOn()
        ? [
            section(
              'question',
              'Questions',
              left.questions,
              of('question'),
              'No questions. An open one stops the confirmation until its author closes it.',
            ),
            section(
              'comment',
              'Comments',
              left.comments,
              of('comment'),
              'No comments. An open one stops the confirmation until its author closes it.',
            ),
          ]
        : []),
    ];
  });

  protected toggleSection(id: SectionId) {
    this.opened.update(set => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected add(event: Event) {
    event.preventDefault();
    if (!this.draft().trim()) return;
    const kind = this.kind() === 'Comment' ? 'comment' : 'question';
    const about = this.about();
    if (about) {
      this.t.add(
        this.draft(),
        about.step,
        this.placeOf(about),
        kind,
        about.target,
      );
      this.t.asked.set(null);
    } else {
      const step = this.aboutStep() ? this.w.step() : undefined;
      this.t.add(this.draft(), step, this.w.steps[this.w.step()], kind);
    }
    this.draft.set('');
    // The new item is seen where it went
    this.opened.update(set => new Set(set).add(kind));
  }

  /** "Statistics · Kaspars", "Goal order · #2"; the API takes up to 80 characters. */
  protected placeOf({ target, name, step }: TodoAsked) {
    const what = 'goal' in target ? `#${target.goal}` : name;
    return `${this.w.steps[step]} · ${what}`.slice(0, 80);
  }

  protected startEdit(item: GameTodo) {
    this.editing.set(item.id);
    this.focus(`[data-todo="${item.id}"] [data-edit] textarea`);
  }

  protected stopEdit(item: GameTodo) {
    if (this.editing() !== item.id) return;
    this.editing.set(null);
    this.focus(`[data-todo="${item.id}"] button[aria-label^="Edit"]`);
  }

  protected saveWords(event: Event, item: GameTodo, words: string) {
    event.preventDefault();
    // The field stays until the server has the words
    this.t.edit(item, words, () => this.stopEdit(item));
  }

  private focus(selector: string) {
    afterNextRender(
      () => {
        const el = this.host.nativeElement.querySelector<HTMLElement>(selector);
        // A long list scrolls inside the panel
        el?.scrollIntoView?.({ block: 'nearest' });
        el?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected reply(event: Event, item: GameTodo, field: HTMLInputElement) {
    event.preventDefault();
    // The words stay in the field until the server has them
    this.t.reply(item, field.value, () => (field.value = ''));
  }

  protected force(event: Event, item: GameTodo, reason: string) {
    event.preventDefault();
    if (!reason.trim()) return;
    this.t.toggle(item, reason.trim(), () => this.forcing.set(null));
  }
}
