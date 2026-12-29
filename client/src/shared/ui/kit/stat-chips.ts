import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
} from '@angular/core';
import { IconComponent } from './icon';

/** One number of a player with the icon of its metric; `label` is the tooltip and the spoken name. */
export interface StatChip {
  icon: string;
  value: string;
  label: string;
}

/**
 * A row of numbers, each behind the icon of its metric with its name in a tooltip (S10.127):
 * the season of a player in a select or a list, without a legend line above. Not a button, so
 * it may sit inside an option of a listbox. `compact` is one low quiet line beside a name; the
 * width of the container around it decides how many of the numbers, from the first, are shown.
 */
@Component({
  selector: 'sfl-stat-chips',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
  styles: `
    /* Columns of one width (owner 2026-12-21): the numbers of the rows stand under each other,
       a narrow list wraps them into rows of the same columns */
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, 4.5em);
      column-gap: 6px;
      row-gap: 2px;
      align-items: center;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    span.chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      cursor: help;
    }
    sfl-icon {
      flex: none;
    }
    b {
      color: var(--sfl-text);
      font-weight: 600;
    }
    :host(.compact) {
      display: flex;
      flex: none;
      column-gap: 4px;
      font-size: var(--sfl-fs-label);
    }
    :host(.compact) .chip {
      width: 3.6em;
      gap: 3px;
    }
    :host(.compact) b {
      color: inherit;
      font-weight: 400;
    }
    @container (max-width: 519px) {
      :host(.compact) .chip:nth-child(n + 5) {
        display: none;
      }
    }
    @container (max-width: 339px) {
      :host(.compact) .chip:nth-child(n + 3) {
        display: none;
      }
    }
    @container (max-width: 259px) {
      :host(.compact) .chip:nth-child(n + 2) {
        display: none;
      }
    }
  `,
  template: `
    @for (s of stats(); track s.label) {
      <span
        class="chip"
        [attr.title]="s.label"
        [attr.data-stat]="s.icon"
      >
        <sfl-icon
          aria-hidden="true"
          [name]="s.icon"
          [size]="compact() ? 14 : 18"
        />
        <span class="k-visually-hidden">{{ s.label }}</span>
        <b>{{ s.value }}</b>
      </span>
    }
  `,
})
export class StatChipsComponent {
  readonly stats = input.required<readonly StatChip[]>();
  readonly compact = input(false, { transform: booleanAttribute });
}
