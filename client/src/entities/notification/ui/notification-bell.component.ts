import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SHELL_TEXTS } from '@shared/i18n/shell';
// Straight from the file, not the index of the kit: the bell is in the first bundle (S12.3)
import { PageDirective } from '@shared/ui/kit/feature';
import { IconComponent } from '@shared/ui/kit/icon';
import { NotificationCountsStore } from '../model/notification-counts.store';

/**
 * The bell of the header (S10.159): a link to the notifications with the number of the unread.
 * The number is in the name of the link and not a live region: its growth does not interrupt
 * what the screen reader says.
 */
@Component({
  selector: 'sfl-notification-bell',
  imports: [PageDirective, IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
    }
    a {
      position: relative;
      display: inline-grid;
      place-content: center;
      width: 40px;
      height: 40px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
    }
    a:hover {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
      text-decoration: none;
    }
    a:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .count {
      position: absolute;
      top: -6px;
      right: -6px;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      box-sizing: border-box;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      box-shadow: 0 0 0 2px var(--sfl-bg);
      font: 700 var(--sfl-fs-label) / 20px var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
  `,
  template: `
    <a
      *sflPage="'/notifications'"
      routerLink="/notifications"
      [attr.aria-label]="name()"
      [title]="name()"
    >
      <sfl-icon
        name="bell"
        [size]="20"
      />
      @if (total()) {
        <span
          class="count"
          aria-hidden="true"
        >
          {{ total() > 99 ? '99+' : total() }}
        </span>
      }
    </a>
  `,
})
export class NotificationBellComponent {
  private readonly store = inject(NotificationCountsStore);
  protected readonly total = this.store.total;
  protected readonly name = computed(() => {
    const words = SHELL_TEXTS().bell;
    return this.total() ? words.unread(this.total()) : words.name;
  });

  constructor() {
    this.store.watch(inject(DestroyRef));
  }
}
