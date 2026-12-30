import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';
import { gameStageLook } from '@entities/game';
import { KIT } from '@shared/ui/kit';
import {
  wizardActions,
  wizardMenus,
  type WizardAction,
  type WizardMenuId,
} from '../../model/wizard-actions';
import { WizardTodos } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';
import { WizardHistoryComponent } from './wizard-history';
import { WizardStoryComponent } from './wizard-story';
import { WizardTodosComponent } from './wizard-todos';

/**
 * The toolbar of the step (S10.123, S10.124), round icons in the bottom right corner of main:
 * on the left the menus (the to-do list, the note of the staff), then Back, the actions of the
 * step and Next. Each icon has a hint above it, on hover and on focus; the pointer can move
 * onto it, Escape hides it (WCAG 1.4.13). An action that cannot run is `aria-disabled`: it
 * stays in the Tab order, so its hint can be read from the keyboard.
 *
 * A menu opens as a panel over the toolbar, one at a time. A click on the page leaves it open,
 * so the note stays at hand while the step is filled; its button, × or Escape close it. Closed
 * panels stay in the page, hidden: nothing typed in them is lost.
 */
@Component({
  selector: 'sfl-wizard-actions',
  imports: [
    WizardHistoryComponent,
    WizardStoryComponent,
    WizardTodosComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown.escape)': 'escape()',
  },
  styles: `
    :host {
      position: fixed;
      right: calc(var(--sfl-gap) + var(--sfl-note-room, 0px));
      bottom: calc(var(--sfl-gap) + env(safe-area-inset-bottom, 0px));
      z-index: 60;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius-pill);
      background: color-mix(in srgb, var(--sfl-surface-2) 92%, transparent);
      backdrop-filter: blur(8px);
      box-shadow: 0 10px 28px rgb(0 0 0 / 50%);
    }
    .slot {
      position: relative;
      display: inline-flex;
    }
    /* Three groups: the menus, the way through the steps, the actions of the step */
    .slot[data-stage-slot] + .slot,
    .slot[data-menu] + .slot:not([data-menu]),
    .slot[data-act='back'] + .slot:not([data-act='next']),
    .slot:not([data-act='back']):not([data-menu]) + .slot[data-act='next'] {
      margin-left: 6px;
      padding-left: 12px;
      border-left: 1px solid var(--sfl-border);
    }
    button.icon {
      position: relative;
      display: inline-grid;
      place-content: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 50%;
      background: transparent;
      color: var(--sfl-text);
      cursor: pointer;
      transition:
        background 0.15s,
        color 0.15s,
        transform 0.1s;
    }
    button.icon:hover:not([aria-disabled='true']),
    button.icon[aria-expanded='true'] {
      background: var(--sfl-surface);
      border-color: var(--sfl-border);
      color: var(--sfl-accent);
    }
    button.icon[aria-expanded='true'] {
      border-color: var(--sfl-accent);
    }
    button.icon[data-tone='open'] {
      color: var(--sfl-note);
    }
    button.icon[data-menu-button][data-tone='ok'] {
      color: var(--sfl-pos);
    }
    button.icon[data-menu-button][data-tone='error'] {
      color: var(--sfl-neg);
    }
    button.icon[data-menu-button][data-tone='error'] .badge {
      background: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    .menu[data-tone='error'] {
      border-color: var(--sfl-neg);
    }
    button.icon:active:not([aria-disabled='true']) {
      transform: scale(0.94);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    button.icon[data-tone='primary'],
    button.icon[data-tone='ready'] {
      width: 52px;
      height: 52px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    button.icon[data-tone='primary']:hover:not([aria-disabled='true']),
    button.icon[data-tone='ready']:hover:not([aria-disabled='true']) {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      box-shadow: 0 0 0 4px
        color-mix(in srgb, var(--sfl-accent) 25%, transparent);
    }
    button.icon[data-tone='danger'] {
      width: 52px;
      height: 52px;
      background: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    button.icon[data-tone='ready'] {
      animation: wz-glow 1.6s ease-out 1;
    }
    button.icon[aria-disabled='true'] {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .badge {
      position: absolute;
      top: 0;
      right: 0;
      min-width: 18px;
      height: 18px;
      padding: 0 4px;
      box-sizing: border-box;
      border-radius: 9px;
      background: var(--sfl-note);
      color: var(--sfl-on-note);
      font: 700 var(--sfl-fs-label) / 18px var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .dot {
      position: absolute;
      top: 6px;
      right: 6px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--sfl-accent);
    }
    @keyframes wz-glow {
      from {
        box-shadow: 0 0 0 0
          color-mix(in srgb, var(--sfl-accent) 70%, transparent);
      }
      to {
        box-shadow: 0 0 0 10px transparent;
      }
    }
    /* ---- the hint: above the icon; the bar stands at the right edge, so it opens to the left */
    .tip {
      position: absolute;
      bottom: calc(100% + 12px);
      right: 0;
      width: max-content;
      max-width: min(260px, calc(100vw - 2 * var(--sfl-gap)));
      padding: 10px 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      box-shadow: 0 8px 20px rgb(0 0 0 / 45%);
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      line-height: 1.4;
      text-align: left;
      animation: rise 0.12s ease-out;
    }
    /* A bridge over the gap, so the pointer can move from the icon onto the hint */
    .tip::after {
      content: '';
      position: absolute;
      inset: 100% 0 -12px;
    }
    .tip[hidden],
    .menu[hidden] {
      display: none;
    }
    .tip b {
      display: block;
      margin-bottom: 2px;
      color: var(--sfl-text);
      font-size: var(--sfl-fs-sm);
    }
    .tip .waits {
      display: flex;
      gap: 6px;
      align-items: flex-start;
      margin-top: 6px;
      color: var(--sfl-note);
    }
    /* ---- the menu: a panel over the toolbar, never wider than the screen */
    .menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 10px);
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-sizing: border-box;
      width: min(380px, calc(100vw - 2 * var(--sfl-gap)));
      max-height: min(62vh, 560px);
      padding: 12px 14px 14px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      box-shadow: 0 14px 36px rgb(0 0 0 / 55%);
      animation: rise 0.14s ease-out;
    }
    .menu[data-tone='open'] {
      border-color: var(--sfl-note);
    }
    .menu header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .menu h2 {
      margin: 0;
      font: 600 var(--sfl-fs-sm) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .menu .close {
      display: inline-grid;
      place-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--sfl-muted);
      cursor: pointer;
    }
    .menu .close:hover {
      color: var(--sfl-text);
      background: var(--sfl-surface);
    }
    .menu .body {
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: auto;
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(4px);
      }
    }
    /* ---- the state of the saving (S10.144); a new state starts its own animation */
    button.save {
      color: var(--sfl-muted);
    }
    button.save[data-save='saved'] {
      color: var(--sfl-pos);
      animation: wz-saved 0.45s ease-out;
    }
    button.save[data-save='pending'] {
      border-color: color-mix(in srgb, var(--sfl-accent) 60%, transparent);
      color: var(--sfl-accent);
      animation: wz-ask 1.8s ease-out infinite;
    }
    button.save[data-save='pending'] sfl-icon {
      animation: wz-lift 1.8s ease-in-out infinite;
    }
    button.save[data-save='saving'] sfl-icon {
      animation: wz-spin 0.9s linear infinite;
    }
    button.save[data-save='failed'] {
      border-color: var(--sfl-neg);
      color: var(--sfl-neg);
      animation: wz-ask-neg 1.8s ease-out infinite;
    }
    button.save[data-save='failed'] .dot {
      background: var(--sfl-neg);
    }
    button.save[data-save='invalid'] {
      color: var(--sfl-note);
    }
    /* ---- the stage of the game (S10.145): the colours of sfl-game-stage */
    button.stage[data-game-stage='next'],
    button.stage[data-game-stage='draft'] {
      color: var(--sfl-accent);
    }
    button.stage[data-game-stage='review'] {
      color: var(--sfl-note);
    }
    button.stage[data-game-stage='published'] {
      color: var(--sfl-pos);
    }
    button.stage[data-game-stage='later'],
    button.stage[data-game-stage='missing'],
    button.stage[data-game-stage='skipped'] {
      color: var(--sfl-muted);
    }
    button.stage[aria-disabled='true'] {
      opacity: 1;
      cursor: default;
    }
    button.save[aria-disabled='true'] {
      opacity: 1;
      cursor: default;
    }
    @keyframes wz-saved {
      0% {
        transform: scale(0.6);
        box-shadow: 0 0 0 0 color-mix(in srgb, var(--sfl-pos) 60%, transparent);
      }
      60% {
        transform: scale(1.12);
      }
      100% {
        transform: scale(1);
        box-shadow: 0 0 0 12px transparent;
      }
    }
    @keyframes wz-ask {
      0% {
        box-shadow: 0 0 0 0
          color-mix(in srgb, var(--sfl-accent) 55%, transparent);
      }
      70%,
      100% {
        box-shadow: 0 0 0 12px transparent;
      }
    }
    @keyframes wz-ask-neg {
      0% {
        box-shadow: 0 0 0 0 color-mix(in srgb, var(--sfl-neg) 55%, transparent);
      }
      70%,
      100% {
        box-shadow: 0 0 0 12px transparent;
      }
    }
    @keyframes wz-lift {
      0%,
      55%,
      100% {
        transform: translateY(0);
      }
      25% {
        transform: translateY(-3px);
      }
    }
    @keyframes wz-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      button.icon,
      button.icon[data-tone='ready'],
      button.save,
      button.save sfl-icon,
      .tip,
      .menu {
        animation: none;
        transition: none;
      }
    }
  `,
  template: `
    @for (m of menus(); track m.id) {
      <section
        class="menu"
        role="dialog"
        [id]="'wz-menu-' + m.id"
        [attr.data-menu-panel]="m.id"
        [attr.data-tone]="m.tone"
        [attr.aria-label]="m.label"
        [hidden]="opened() !== m.id"
      >
        <header>
          <h2>{{ m.label }}</h2>
          <button
            type="button"
            class="close"
            [attr.aria-label]="'Close ' + m.label"
            (click)="close()"
          >
            <sfl-icon
              name="close"
              [size]="16"
            />
          </button>
        </header>
        <div class="body">
          @switch (m.id) {
            @case ('todos') {
              <sfl-wizard-todos (fixed)="close()" />
              @if (w.historyOn()) {
                <sfl-wizard-history
                  [active]="opened() === 'todos'"
                  (opened)="close()"
                />
              }
            }
            @case ('note') {
              <sfl-wizard-story [inMenu]="true" />
            }
          }
        </div>
      </section>
    }
    <div
      class="bar"
      role="toolbar"
      aria-label="Step actions"
    >
      <!-- The state of the saving (S10.144): one button, its icon and look follow the state -->
      @let s = save();
      <span
        class="slot"
        data-save-slot
        (mouseenter)="shown.set('save')"
        (mouseleave)="shown.set(null)"
      >
        <button
          type="button"
          class="icon save"
          [attr.data-save]="s.state"
          [attr.aria-disabled]="s.action ? null : 'true'"
          [attr.aria-busy]="s.state === 'saving' ? 'true' : null"
          aria-describedby="wz-act-tip-save"
          (focus)="shown.set('save')"
          (blur)="shown.set(null)"
          (click)="w.runSaveStatus()"
        >
          <sfl-icon
            [name]="s.icon"
            [size]="22"
          />
          <span class="k-visually-hidden">{{ s.label }}</span>
          @if (s.state === 'pending' || s.state === 'failed') {
            <span
              class="dot"
              aria-hidden="true"
            ></span>
          }
        </button>
        <span
          class="tip"
          role="tooltip"
          id="wz-act-tip-save"
          [hidden]="shown() !== 'save'"
        >
          <b>{{ s.label }}</b>
          {{ s.hint }}
        </span>
      </span>
      <!-- The stage of the game (S10.145): the same icon and word as in the header -->
      @let st = stage();
      <span
        class="slot"
        data-stage-slot
        (mouseenter)="shown.set('stage')"
        (mouseleave)="shown.set(null)"
      >
        <button
          type="button"
          class="icon stage"
          [attr.data-game-stage]="w.stage()"
          [attr.aria-disabled]="reviewOpen() ? null : 'true'"
          aria-describedby="wz-act-tip-stage"
          (focus)="shown.set('stage')"
          (blur)="shown.set(null)"
          (click)="reviewOpen() && w.openReview()"
        >
          <sfl-icon
            [name]="st.icon"
            [size]="22"
          />
          <span class="k-visually-hidden">
            {{ st.label }}{{ w.stageDetail() ? ' · ' + w.stageDetail() : '' }}
          </span>
          @if (w.stageMine() === 'turn') {
            <span
              class="dot"
              aria-hidden="true"
            ></span>
          }
        </button>
        <span
          class="tip"
          role="tooltip"
          id="wz-act-tip-stage"
          [hidden]="shown() !== 'stage'"
        >
          <b>
            {{ st.label }}{{ w.stageDetail() ? ' · ' + w.stageDetail() : '' }}
          </b>
          {{ st.hint }}
          @if (w.stageMine() === 'turn') {
            <span class="waits">Your turn: Confirm is open</span>
          } @else if (w.stageMine() === 'finish') {
            <span class="waits">
              To finish: the review lists what is missing
            </span>
          }
        </span>
      </span>
      @for (m of menus(); track m.id) {
        <span
          class="slot"
          [attr.data-menu]="m.id"
          (mouseenter)="shown.set(m.id)"
          (mouseleave)="shown.set(null)"
        >
          <button
            type="button"
            class="icon"
            aria-haspopup="dialog"
            [attr.data-menu-button]="m.id"
            [attr.data-tone]="m.tone"
            [attr.aria-expanded]="opened() === m.id"
            [attr.aria-controls]="'wz-menu-' + m.id"
            [attr.aria-describedby]="'wz-act-tip-' + m.id"
            (focus)="shown.set(m.id)"
            (blur)="shown.set(null)"
            (click)="toggle(m.id)"
          >
            <sfl-icon
              [name]="m.icon"
              [size]="22"
            />
            <span class="k-visually-hidden">{{ m.label }}</span>
            @if (m.badge) {
              <span
                class="badge"
                aria-hidden="true"
              >
                {{ m.badge }}
              </span>
            } @else if (m.dot) {
              <span
                class="dot"
                data-dot
                aria-hidden="true"
              ></span>
            }
          </button>
          <span
            class="tip"
            role="tooltip"
            [id]="'wz-act-tip-' + m.id"
            [hidden]="shown() !== m.id || opened() === m.id"
          >
            <b>{{ m.label }}</b>
            {{ m.hint }}
          </span>
        </span>
      }
      @for (a of actions(); track a.id) {
        <span
          class="slot"
          [attr.data-act]="a.id"
          (mouseenter)="shown.set(a.id)"
          (mouseleave)="shown.set(null)"
        >
          <button
            type="button"
            class="icon"
            [attr.data-action]="a.id"
            [attr.data-tone]="a.tone"
            [attr.aria-disabled]="a.disabled ? 'true' : null"
            [attr.aria-describedby]="'wz-act-tip-' + a.id"
            (focus)="shown.set(a.id)"
            (blur)="shown.set(null)"
            (click)="run(a)"
          >
            <sfl-icon
              [name]="a.icon"
              [size]="a.tone === 'ghost' ? 22 : 24"
            />
            <span class="k-visually-hidden">{{ a.label }}</span>
          </button>
          <span
            class="tip"
            role="tooltip"
            [id]="'wz-act-tip-' + a.id"
            [hidden]="shown() !== a.id"
          >
            <b>{{ a.label }}</b>
            {{ a.hint }}
            @if (a.waits) {
              <span
                class="waits"
                data-waits
              >
                <sfl-icon
                  name="info"
                  [size]="14"
                />
                {{ a.waits }}
              </span>
            }
          </span>
        </span>
      }
    </div>
  `,
})
export class WizardActionsComponent {
  protected readonly w = inject(WizardState);
  private readonly todos = inject(WizardTodos);
  protected readonly save = this.w.saveStatus;
  protected readonly stage = computed(() => gameStageLook(this.w.stage()));
  protected readonly reviewOpen = computed(
    () => this.w.open()[this.w.steps.length - 1] ?? false,
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** The icon whose hint is open. */
  protected readonly shown = signal<string | null>(null);
  /** The menu chosen; it is open while the step has it. */
  private readonly chosen = signal<WizardMenuId | null>(null);

  protected readonly menus = computed(() =>
    wizardMenus({
      step: this.w.step(),
      left: this.w.toCheck(),
      broken: this.w.checksState().errors,
      note: this.w.game().staffNote ?? '',
    }),
  );
  protected readonly opened = computed(() => {
    const id = this.chosen();
    return this.menus().some(m => m.id === id) ? id : null;
  });

  protected readonly actions = computed(() =>
    wizardActions({
      steps: this.w.steps,
      step: this.w.step(),
      next: this.w.next(),
      previous: this.w.previous(),
      numberOf: step => this.w.numberOf(step),
      nextOpen: this.w.open()[this.w.next()] ?? false,
      mark: this.w.marks()[this.w.step()] ?? 'none',
      waitsFor: this.w.waitsFor(),
      locked: this.w.locked(),
      swapEnabled: this.w.store.swapEnabled(),
    }),
  );

  constructor() {
    // A notification leads into "To check" (S10.159), once the game is there
    let led = false;
    effect(() => {
      if (led || !this.w.askedCheck() || !this.w.game().id) return;
      led = true;
      untracked(() => this.chosen.set('todos'));
    });
    // The checker would rather ask than change the game (S10.158)
    effect(() => {
      if (!this.w.askInstead()) return;
      untracked(() => this.openMenu('todos'));
    });
    // The flag of a player or a goal (S10.100): the list itself moves the focus to the item
    effect(() => {
      if (!this.todos.asked()) return;
      untracked(() => this.chosen.set('todos'));
    });
  }

  protected toggle(id: WizardMenuId) {
    if (this.opened() === id) this.close();
    else this.openMenu(id);
  }

  private openMenu(id: WizardMenuId) {
    this.chosen.set(id);
    this.shown.set(null);
    // The field of the menu takes the cursor once the panel is shown
    afterNextRender(
      () =>
        this.find<HTMLElement>(
          `#wz-menu-${id} textarea, #wz-menu-${id} #wz-todo-new`,
        )?.focus(),
      { injector: this.injector },
    );
  }

  protected close() {
    const id = this.opened();
    this.chosen.set(null);
    if (id) this.find<HTMLElement>(`[data-menu-button="${id}"]`)?.focus();
  }

  protected escape() {
    if (this.opened()) this.close();
    else this.shown.set(null);
  }

  protected run(a: WizardAction) {
    if (a.disabled) return;
    switch (a.id) {
      case 'back':
        this.w.go(this.w.previous());
        break;
      case 'next':
        this.w.go(this.w.next());
        break;
      case 'swap-captains':
      case 'swap-squads':
        this.w.swapSquads();
        break;
      case 'swap-colours':
        this.w.swapColours();
        break;
    }
  }

  private find<T extends Element>(selector: string) {
    return this.host.nativeElement.querySelector<T>(selector);
  }
}
