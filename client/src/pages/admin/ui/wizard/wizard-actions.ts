import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import {
  wizardActions,
  type WizardAction,
  type WizardActionId,
} from '../../model/wizard-actions';
import { WizardState } from '../../model/wizard.state';

/**
 * The toolbar of the step (S10.123): Back, the actions of the step and Next as round icons
 * in the bottom right corner of main (the dock holds the left one). Each icon has a hint
 * above it, on hover and on focus; the pointer can move onto it, Escape hides it (WCAG 1.4.13).
 * An action that cannot run is `aria-disabled`: it stays in the Tab order, so its hint can be
 * read from the keyboard.
 */
@Component({
  selector: 'sfl-wizard-actions',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'toolbar',
    'aria-label': 'Step actions',
    '(keydown.escape)': 'shown.set(null)',
  },
  styles: `
    :host {
      position: fixed;
      right: var(--sfl-gap);
      bottom: calc(var(--sfl-gap) + env(safe-area-inset-bottom, 0px));
      z-index: 60;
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
    /* The actions of the step stand apart from the way through the steps */
    .slot[data-act='back'] + .slot:not([data-act='next']),
    .slot:not([data-act='back']) + .slot[data-act='next'] {
      margin-left: 6px;
      padding-left: 12px;
      border-left: 1px solid var(--sfl-border);
    }
    button {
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
    button:hover:not([aria-disabled='true']) {
      background: var(--sfl-surface);
      border-color: var(--sfl-border);
      color: var(--sfl-accent);
    }
    button:active:not([aria-disabled='true']) {
      transform: scale(0.94);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    button[data-tone='primary'],
    button[data-tone='ready'] {
      width: 52px;
      height: 52px;
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    button[data-tone='primary']:hover:not([aria-disabled='true']),
    button[data-tone='ready']:hover:not([aria-disabled='true']) {
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      box-shadow: 0 0 0 4px
        color-mix(in srgb, var(--sfl-accent) 25%, transparent);
    }
    button[data-tone='danger'] {
      width: 52px;
      height: 52px;
      background: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    button[data-tone='ready'] {
      animation: wz-glow 1.6s ease-out 1;
    }
    button[aria-disabled='true'] {
      opacity: 0.4;
      cursor: not-allowed;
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
    /* ---- the hint: above the icon, kept inside the screen at both ends of the bar */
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
      animation: tip-in 0.12s ease-out;
    }
    /* A bridge over the gap, so the pointer can move from the icon onto the hint */
    .tip::after {
      content: '';
      position: absolute;
      inset: 100% 0 -12px;
    }
    .tip[hidden] {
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
    @keyframes tip-in {
      from {
        opacity: 0;
        transform: translateY(4px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      button,
      button[data-tone='ready'],
      .tip {
        animation: none;
        transition: none;
      }
    }
  `,
  template: `
    @for (a of actions(); track a.id) {
      <span
        class="slot"
        [attr.data-act]="a.id"
        (mouseenter)="shown.set(a.id)"
        (mouseleave)="shown.set(null)"
      >
        <button
          type="button"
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
  `,
})
export class WizardActionsComponent {
  private readonly w = inject(WizardState);
  /** The action whose hint is open. */
  protected readonly shown = signal<WizardActionId | null>(null);

  protected readonly actions = computed(() =>
    wizardActions({
      steps: this.w.steps,
      step: this.w.step(),
      next: this.w.next(),
      nextOpen: this.w.open()[this.w.next()] ?? false,
      mark: this.w.marks()[this.w.step()] ?? 'none',
      waitsFor: this.w.waitsFor(),
      locked: this.w.locked(),
      swapEnabled: this.w.store.swapEnabled(),
    }),
  );

  protected run(a: WizardAction) {
    if (a.disabled) return;
    switch (a.id) {
      case 'back':
        this.w.step.set(this.w.step() - 1);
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
}
