import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { dockLabel, WizardDock } from '../../model/wizard-dock';

/**
 * The dock of the wizard (S10.99, S10.103): a folded panel is a round icon in the bottom left
 * corner, with the number of its open items or a dot when it holds text; pressed, the panel
 * opens where it was.
 */
@Component({
  selector: 'sfl-wizard-dock',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'toolbar',
    'aria-label': 'Minimized panels',
    '[attr.hidden]': 'dock.folded().length ? null : ""',
  },
  styles: `
    :host {
      position: fixed;
      /* The bottom left corner of main, not of the window: the menu stays free (owner 2026-12-20) */
      left: calc(var(--sfl-main-left, 0px) + var(--sfl-gap));
      bottom: var(--sfl-gap);
      z-index: 70;
      display: flex;
      gap: 10px;
    }
    :host([hidden]) {
      display: none;
    }
    button {
      position: relative;
      display: inline-grid;
      place-content: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 1px solid var(--sfl-border);
      border-radius: 50%;
      background: var(--sfl-surface-2, var(--sfl-surface));
      color: var(--sfl-text);
      box-shadow: 0 8px 20px rgb(0 0 0 / 45%);
      cursor: pointer;
    }
    button[data-tone] {
      border-width: 2px;
    }
    button[data-tone='ok'] {
      border-color: var(--sfl-pos);
    }
    button[data-tone='open'] {
      border-color: var(--sfl-neg);
    }
    button:hover,
    button:focus-visible {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
    }
    .badge {
      position: absolute;
      top: -4px;
      right: -4px;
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
      top: 2px;
      right: 2px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--sfl-accent);
    }
  `,
  template: `
    @for (p of dock.folded(); track p.id) {
      <button
        type="button"
        [attr.data-dock]="p.id"
        [attr.data-tone]="p.tone"
        [attr.aria-label]="label(p)"
        [title]="label(p)"
        (click)="dock.restore(p.id)"
      >
        <sfl-icon
          [name]="p.icon"
          [size]="20"
        />
        @if (p.badge) {
          <span
            class="badge"
            aria-hidden="true"
          >
            {{ p.badge }}
          </span>
        } @else if (p.dot) {
          <span
            class="dot"
            aria-hidden="true"
          ></span>
        }
      </button>
    }
  `,
})
export class WizardDockComponent {
  protected readonly dock = inject(WizardDock);
  protected readonly label = dockLabel;
}
