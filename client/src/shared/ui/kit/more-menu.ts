import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PageLink } from '@shared/config/page-flags';
import { PageLinkPipe } from './feature';

/** An item of the menu: a link, or an action that `picked` names by its key. */
export interface MoreItem {
  readonly key: string;
  readonly label: string;
  readonly link?: PageLink;
  /** A loss: red, after a line. */
  readonly danger?: boolean;
}

/**
 * The three dots of a row: its rare and dangerous actions (S10.197). The menu button of the
 * WAI-ARIA APG from the CDK: arrows, Home, End, letters, Escape gives the focus back.
 */
@Component({
  selector: 'sfl-more-menu',
  imports: [CdkMenu, CdkMenuItem, CdkMenuTrigger, PageLinkPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
    }
    .dots {
      width: var(--sfl-target);
      min-height: var(--sfl-target);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      cursor: pointer;
    }
    .dots:hover,
    .dots[aria-expanded='true'] {
      border-color: var(--sfl-accent);
    }
    .dots:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .menu {
      display: flex;
      flex-direction: column;
      min-width: 200px;
      max-width: calc(100vw - 24px);
      padding: 4px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
    }
    .item {
      display: flex;
      align-items: center;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      font: 500 var(--sfl-fs-sm) var(--sfl-font-body);
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    .item:hover,
    .item:focus {
      background: var(--sfl-surface-2);
    }
    .item:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: -2px;
    }
    .item.danger {
      color: var(--sfl-neg);
    }
    .item + .item.danger {
      margin-top: 4px;
      box-shadow: 0 -3px 0 -2px var(--sfl-border);
    }
  `,
  template: `
    <button
      type="button"
      class="dots"
      data-more
      [cdkMenuTriggerFor]="menu"
      [attr.aria-label]="label()"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle
          cx="5"
          cy="12"
          r="2"
        />
        <circle
          cx="12"
          cy="12"
          r="2"
        />
        <circle
          cx="19"
          cy="12"
          r="2"
        />
      </svg>
    </button>
    <ng-template #menu>
      <div
        cdkMenu
        class="menu"
        [attr.aria-label]="label()"
      >
        @for (item of items(); track item.key) {
          @if (item.link; as link) {
            <a
              cdkMenuItem
              class="item"
              [routerLink]="link | sflPage"
            >
              {{ item.label }}
            </a>
          } @else {
            <button
              type="button"
              cdkMenuItem
              class="item"
              [class.danger]="item.danger"
              (cdkMenuItemTriggered)="picked.emit(item.key)"
            >
              {{ item.label }}
            </button>
          }
        }
      </div>
    </ng-template>
  `,
})
export class MoreMenuComponent {
  /** What the button is for: "More actions for game 7". */
  readonly label = input.required<string>();
  readonly items = input.required<readonly MoreItem[]>();
  readonly picked = output<string>();
}
